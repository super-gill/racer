/**
 * Coachwork: what the everyday road machines (everydayBodies.js, everydayCowls.js) are drawn with, on top of podKit.js.
 *
 * A Shell is a body panelled like a car's: a floor, sides, shoulders and a top, swept along X through stations. Windows,
 * doors, lamps, trim and grilles are laid on it by where they are on the side (x, y) or across an end (y, and how far
 * out), so they follow its curves whatever they are.
 */
import * as THREE from 'three';
import { BLACK, CHROME, rounded, tube } from './podKit.js';

export const BOTH = [-1, 1], PLASTIC = 0x1c1d1f, TINT = 0x2f444c, RED = 0xc81e18, AMBER = 0xff9a28, WHITE_LAMP = 0xfff6de, TAIL = 0xe02418;

/** A smooth curve through points that never overshoots: a flat roof stays flat. */
function curve(xs, ys) {
  const n = xs.length, d = [], m = [];
  for (let i = 0; i + 1 < n; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
  return (x) => {
    let i = 0;
    while (i < n - 2 && x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], t = Math.min(1, Math.max(0, (x - xs[i]) / h)), u = 1 - t;
    return ys[i] * (1 + 2 * t) * u * u + m[i] * h * t * u * u + ys[i + 1] * t * t * (3 - 2 * t) - m[i + 1] * h * t * t * u;
  };
}

/** A smooth hump: 1 in the middle, nothing from 1 away. */
const bump = (t) => (Math.abs(t) < 1 ? (1 - t * t) ** 2 : 0);

/** A grid of points, [u][v], as a skin. */
export function grid(nu, nv, at) {
  const pos = [], index = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) pos.push(...at(i / nu, j / nv));
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; index.push(a, a + 1, b, a + 1, b + 1, b); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

// Where round a section its parts meet, from the floor (0) to the middle of the top (1).
const HEM = 0.1, SIDE = 0.55, SHOULDER = 0.74;
const DEFAULTS = [0, 0, 0, 0, 0, 0.14, 0.08, 0.03, 0.03];

export class Shell {
  /**
   * stations: [x, floor, top, half width at the floor, half width at the top, shoulder radius, hem radius, crown, belly], from back to front.
   * bow: how far the [back, front] ends are bowed out in the middle. lean(x, y): moves a point along x, for a raked nose.
   * swells: haunches, pressed out of the same panels: [x, y, half length, half height, how far out, how far up].
   */
  constructor(stations, { bow = [0.05, 0.05], lean = null, swells = [] } = {}) {
    const xs = stations.map((s) => s[0]);
    this.x0 = xs[0]; this.x1 = xs[xs.length - 1]; this.bow = bow; this.lean = lean; this.swells = swells;
    this.curves = DEFAULTS.map((d, k) => (k ? curve(xs, stations.map((s) => s[k] ?? d)) : null));
  }

  /** One point: v runs from -1 (the floor, left) over the top (0) to 1 (the floor, right).
   * @returns {[number, number, number]} */
  raw(x, v) {
    const [y0, y1, w0, w1, r0, h0, crown, belly] = this.curves.slice(1).map((c) => c(x)), t = 1 - Math.abs(v), tall = y1 - y0;
    const r = Math.min(r0, tall * 0.8, w1 * 0.9), h = Math.min(h0, Math.max(0, tall - r) * 0.8, w0 * 0.9);
    let y, z;
    if (t < HEM) { const a = t / HEM * Math.PI / 2; y = y0 + h * (1 - Math.cos(a)); z = w0 - h + h * Math.sin(a); }
    else if (t < SIDE) { const u = (t - HEM) / (SIDE - HEM); y = y0 + h + (tall - r - h) * u; z = w0 + (w1 - w0) * u + belly * 4 * u * (1 - u); }
    else if (t < SHOULDER) { const a = (t - SIDE) / (SHOULDER - SIDE) * Math.PI / 2; y = y1 - r + r * Math.sin(a); z = w1 - r + r * Math.cos(a); }
    else { const u = 1 - (t - SHOULDER) / (1 - SHOULDER); y = y1 + crown * (1 - u * u); z = (w1 - r) * u; }
    for (const [sx, sy, long, tall, out, up] of this.swells) {
      const b = bump((x - sx) / long);
      if (!b) continue;
      const lift = up * b * bump((z - (w1 - 0.14)) / 0.3);
      z += out * b * bump((y - sy) / tall);
      if (t >= SIDE) y += lift * Math.min(1, (t - SIDE) / (SHOULDER - SIDE));
    }
    return [x, y, z * (v < 0 ? -1 : 1)];
  }

  /** @returns {[number, number, number]} */
  bent([x, y, z]) { return [x + (this.lean ? this.lean(x, y) : 0), y, z]; }

  /** The same, lifted off the skin. @returns {[number, number, number]} */
  point(x, v, lift = 0) {
    const p = this.bent(this.raw(x, v));
    if (!lift) return p;
    const e = 0.004, side = Math.sign(v) || 1, a = this.bent(this.raw(Math.max(this.x0, x - e), v)), b = this.bent(this.raw(Math.min(this.x1, x + e), v));
    const c = this.bent(this.raw(x, v - e)), d = this.bent(this.raw(x, v + e));
    const n = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(new THREE.Vector3(d[0] - c[0], d[1] - c[1], d[2] - c[2]));
    if (n.lengthSq() < 1e-14) return [p[0], p[1] + lift, p[2]];
    n.normalize();
    if (n.y * (1 - Math.abs(v)) + n.z * side * Math.abs(v) < 0) n.negate();
    return [p[0] + n.x * lift, p[1] + n.y * lift, p[2] + n.z * lift];
  }

  /** Where round the section a height on the side is. */
  round(x, y, side = 1) {
    let a = 0, b = SHOULDER;
    for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (this.raw(x, 1 - m)[1] < y) a = m; else b = m; }
    return side * (1 - (a + b) / 2);
  }
  /** Half its width at a height. */
  wide(x, y) { return Math.abs(this.raw(x, this.round(x, y))[2]); }
  /** The height of the middle of its top. */
  top(x) { return this.raw(x, 0)[1]; }

  /** A piece of the skin between two places along it and two round it. */
  skin(x0, x1, v0, v1, lift = 0, nx = 40, nv = 24) { return grid(nx, nv, (u, v) => this.point(x0 + (x1 - x0) * u, v0 + (v1 - v0) * v, lift)); }
  /** Something on the side, by its corners [x, y]: back low, front low, front high, back high. */
  panel([a, b, c, d], side, lift = 0.008, n = 14) {
    // Facing outwards on either side.
    if (side > 0) [a, b, c, d] = [b, a, d, c];
    return grid(n, n, (u, v) => {
      const mix = (k) => (a[k] * (1 - u) + b[k] * u) * (1 - v) + (d[k] * (1 - u) + c[k] * u) * v, x = mix(0);
      return this.point(x, this.round(x, mix(1), side), lift);
    });
  }
  /** A line drawn along the side through [x, y] points. */
  line(points, side, lift = 0.004) {
    const out = [];
    points.forEach(([x, y], i) => {
      const q = points[i + 1], steps = q ? Math.max(1, Math.ceil(Math.hypot(q[0] - x, q[1] - y) / 0.09)) : 1;
      for (let k = 0; k < steps; k++) { const t = k / steps, px = q ? x + (q[0] - x) * t : x, py = q ? y + (q[1] - y) * t : y; out.push(this.point(px, this.round(px, py, side), lift)); }
    });
    return out;
  }
  /** How far an end is bowed out at a height: less at the chin and the brow, so that it has neither. */
  bowed(way, y) {
    const x = way > 0 ? this.x1 : this.x0, low = this.raw(x, 1)[1], high = this.raw(x, 1 - SHOULDER)[1], h = Math.min(1, Math.max(-1, 2 * (y - low) / (high - low) - 1));
    return this.bow[way > 0 ? 1 : 0] * (1 - 0.8 * h ** 4);
  }
  /** A piece of one end, front (1) or back (-1): between two heights, and two places across (-1 to 1). */
  end(way, y0, y1, k0 = -1, k1 = 1, lift = 0, n = 18) {
    // Facing outwards whichever way it was asked for.
    if ((k1 - k0) * way > 0) [k0, k1] = [k1, k0];
    return grid(10, n, (u, v) => this.spot(way, y0 + (y1 - y0) * u, k0 + (k1 - k0) * v, lift));
  }
  /** A place on an end. */
  spot(way, y, k, lift = 0) {
    const x = way > 0 ? this.x1 : this.x0;
    return this.bent([x + way * (this.bowed(way, y) * (1 - k * k) + lift), y, k * this.wide(x, y)]);
  }

  /** The whole of it. low: { to: how far up from the floor (0 to 0.55, half way up the side is about 0.3), color, finish }, for a different skirt. */
  draw(kit, color, finish = /** @type {any} */ ('gloss'), low = null, nx = 72) {
    const cut = low ? 1 - low.to : 1;
    kit.add(this.skin(this.x0, this.x1, -cut, cut, 0, nx, 64), color, finish);
    if (low) for (const s of BOTH) kit.add(this.skin(this.x0, this.x1, s, s * cut, 0, nx, 14), low.color ?? PLASTIC, low.finish ?? true);
    for (const way of [1, -1]) {
      const x = way > 0 ? this.x1 : this.x0, floor = this.raw(x, 1)[1] + 1e-4, mid = low ? this.raw(x, cut)[1] : floor, high = this.raw(x, 1 - SHOULDER)[1];
      kit.add(this.end(way, mid, high, -1, 1, 0, 24), color, finish);
      if (low) kit.add(this.end(way, floor, mid, -1, 1, 0, 24), low.color ?? PLASTIC, low.finish ?? true);
      // The crown of the top, closed.
      kit.add(grid(2, 24, (u, v) => { const k = v * 2 - 1, edge = this.bent(this.raw(x, (1 - SHOULDER) * k)), flat = this.bent([x + way * this.bowed(way, high) * (1 - k * k), high, edge[2]]); return flat.map((c, i) => c + (edge[i] - c) * u); }), color, finish);
    }
    kit.add(grid(nx, 1, (u, v) => { const x = this.x0 + (this.x1 - this.x0) * u, p = this.point(x, 1); return [p[0], p[1], p[2] * (v * 2 - 1)]; }), PLASTIC, true);
  }
}

/** Both sides of something on a shell. */
export const sides = (kit, shell, corners, color, finish, lift = undefined, n = undefined) => BOTH.forEach((s) => kit.add(shell.panel(corners, s, lift, n), color, finish));
export const lines = (kit, shell, points, r, color, finish = /** @type {any} */ (true), lift = undefined) => BOTH.forEach((s) => tube(kit, shell.line(points, s, lift), r, color, finish, 6));
/** The gap round a door. */
export const seam = (kit, shell, points, r = 0.009) => lines(kit, shell, points, r, 0x141414, true, 0.001);
/** A door handle. */
export const handle = (kit, shell, x, y, color = CHROME, finish = /** @type {any} */ (false)) => BOTH.forEach((s) => { const [px, py, pz] = shell.point(x, shell.round(x, y, s), 0.022); kit.put([px, py, pz], rounded(0.17, 0.034, 0.03), color, finish); });
/** Door mirrors, on short arms. */
export function mirrors(kit, shell, x, y, color, finish = /** @type {any} */ ('gloss'), size = 1) {
  for (const s of BOTH) {
    const [px, py, pz] = shell.point(x, shell.round(x, y, s));
    kit.rod([px, py, pz - s * 0.02], [px + 0.02, py + 0.05 * size, pz + s * 0.09 * size], 0.016, PLASTIC, true);
    kit.put([px + 0.03, py + 0.075 * size, pz + s * 0.13 * size], new THREE.SphereGeometry(0.085 * size, 14, 10).scale(0.75, 0.8, 1.15), color, finish);
    kit.put([px - 0.03 * size, py + 0.075 * size, pz + s * 0.13 * size], new THREE.CircleGeometry(0.066 * size, 14).scale(1.2, 0.85, 1).rotateY(-Math.PI / 2), 0xaebcc2);
  }
}

/**
 * The upper half of a cabin: glass all round, with a roof on posts. house: its Shell, from the belt up.
 * roof: [back, front] of the metal. rail: [back, front] of the strip that runs down the screen, over the doors and down the tail.
 * posts: on each side, [back low, front low, front high, back high] as x only. solid: the same, with no glass in it.
 */
export function glasshouse(kit, house, { color, roof, rail = [house.x0, house.x1], posts = [], glass = TINT, finish = /** @type {any} */ ('gloss'), roofColor = color, thin = 0.5 }) {
  kit.add(house.skin(house.x0, house.x1, -1, 1, 0, 60, 48), glass, 'glass');
  if (roof) kit.add(house.skin(roof[0], roof[1], -(1 - 0.55), 1 - 0.55, 0.012, 40, 30), roofColor, finish);
  for (const s of BOTH) {
    // Broad over the doors, slimmer where it runs down past the screens.
    const over = roof ?? rail;
    kit.add(house.skin(over[0], over[1], s * (1 - thin), s * (1 - (roof ? 0.565 : 0.72)), 0.011, 40, 8), color, finish);
    for (const [a, b] of [[rail[0], over[0]], [over[1], rail[1]]]) if (b - a > 0.02) kit.add(house.skin(a, b, s * (1 - thin), s * (1 - 0.655), 0.011, 30, 8), color, finish);
    for (const [a, b, c, d] of posts) {
      const y = (x) => [house.curves[1](x) + 0.004, house.raw(x, 1 - SIDE)[1]];
      kit.add(house.panel([[a, y(a)[0]], [b, y(b)[0]], [c, y(c)[1]], [d, y(d)[1]]], s, 0.01, 12), color, finish);
    }
  }
}

/** Somebody going to the shops: no helmet. at: the seat. */
export function person(kit, [x, y, z], { shirt, hair = 0x2a1a10, skin = 0xa8744e, hands = false, size = 0.88 }) {
  kit.at(new THREE.Matrix4().makeTranslation(x, y, z).scale(new THREE.Vector3(size, size, size)), () => {
    kit.put([0, 0.3, 0], new THREE.CapsuleGeometry(0.19, 0.26, 4, 12).scale(0.8, 1, 1.1), shirt, true);
    kit.put([0.02, 0.62, 0], new THREE.CylinderGeometry(0.06, 0.07, 0.12, 10), skin, true);
    kit.put([0.03, 0.78, 0], new THREE.SphereGeometry(0.145, 16, 12).scale(1, 1.12, 0.92), skin, true);
    kit.put([0.0, 0.815, 0], new THREE.SphereGeometry(0.16, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55).rotateZ(0.5), hair, true);
    if (hands) for (const s of BOTH) { kit.rod([0.02, 0.46, s * 0.2], [0.2, 0.26, s * 0.26], 0.06, shirt, true); kit.rod([0.2, 0.26, s * 0.26], [0.46, 0.34, s * 0.13], 0.05, shirt, true); }
  });
}

/** A seat with a headrest. at: the middle of its cushion. */
export function seat(kit, [x, y, z], wide, color, { head = true, tall = 0.55 } = {}) {
  kit.put([x + 0.04, y, z], rounded(0.46, 0.15, wide, 0.05), color, true);
  kit.put([x - 0.24, y + tall / 2, z], rounded(0.13, tall, wide, 0.05).rotateZ(0.16), color, true);
  if (head) for (const o of wide > 0.7 ? [-0.27, 0.27] : [0]) kit.put([x - 0.33, y + tall + 0.1, z + o * wide], rounded(0.1, 0.17, 0.24, 0.04).rotateZ(0.16), color, true);
}

/** A steering yoke: two levers in a machine that is flown by its engines, dressed up as a wheel. */
export function wheel(kit, [x, y, z]) {
  kit.put([x, y, z], new THREE.TorusGeometry(0.14, 0.018, 7, 20).rotateY(Math.PI / 2).rotateZ(-0.45), 0x14100c, true);
  kit.rod([x, y, z], [x + 0.18, y - 0.08, z], 0.02, 0x14100c, true);
}

/** A number plate on an end. */
export function plate(kit, shell, way, y, k = 0, color = 0xf2efe2) {
  const p = shell.spot(way, y, k, 0.02);
  kit.put(p, rounded(0.025, 0.12, 0.42), color, true);
  for (const o of [-0.13, -0.06, 0.03, 0.09, 0.15]) kit.put([p[0] + way * 0.015, p[1], p[2] + o], rounded(0.01, 0.065, 0.035), 0x16181a, true);
}

/** A roll cage inside a glasshouse: two hoops, rails, and a cross behind the seat. */
export function cage(kit, house, xs, color = 0xe8e6de, floor = -0.2) {
  const hoop = (x) => { const y = house.top(x) - 0.07, w = house.wide(x, y - 0.1) - 0.09, low = house.wide(x, house.curves[1](x) + 0.05) - 0.08; return [[x, floor, -low], [x, house.curves[1](x) + 0.1, -low], [x, y - 0.03, -w + 0.05], [x, y, -w + 0.16], [x, y, w - 0.16], [x, y - 0.03, w - 0.05], [x, house.curves[1](x) + 0.1, low], [x, floor, low]]; };
  const hoops = xs.map(hoop);
  for (const h of hoops) tube(kit, h, 0.032, color, true, 8);
  for (let i = 0; i + 1 < hoops.length; i++) for (const k of [3, 4]) kit.rod(hoops[i][k], hoops[i + 1][k], 0.03, color, true);
  const back = hoops[0];
  kit.rod(back[1], back[4], 0.026, color, true); kit.rod(back[6], back[3], 0.026, color, true);
}

export { BLACK };
