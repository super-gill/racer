/**
 * Cooling vents: the openings in an engine's bodywork that its cooler works, one design per cooler (parts.js, slot
 * 'flaps'). The openings are real holes, cut out of the paint, with the hot core of the engine behind them, so
 * how hot it is and how far the vents stand open can be read off the pod itself.
 *
 *   vents     NACA duct: a wedge covered by two leaves that slide apart round the body
 *   louvres   a long bank of slats that tilt open
 *   gills     slits like a shark's, each with a cover that slides back off it
 *   shutters  cowl flaps: a ring of petals that fans open, as on old propeller planes
 *   spray     blow-in doors, pulled inwards by the engine's own suction, under a fuel spray bar
 *   bleed     bleed doors: small hatches that snap right open
 *   rattle    three odd hatches that never shut quite the same way
 *   twostage  two small NACA ducts in a row, the second opening after the first
 *   seawater  short banks of thick slats, with a water pipe down the side
 *   cowlflaps a few big petals off a transport plane
 *   radiator  a long bank of narrow bright slats
 *   coldplate rows of small slits, their covers sliding off one after another
 *
 * They sit over the hot end of the engine, between the nozzle and the front of the fins, where there is room on
 * every build. Looks only: what the vents do is in shared/flaps.js. Engine space: +X forward, +Y up, +Z right.
 * Angles are in degrees from the top of the engine towards the right. Both engines share one painted texture, so
 * the holes have to be the same on both, and every design is the same on either side of the top.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const { degToRad, clamp, lerp } = THREE.MathUtils;
const LEAN = 47;                 // where a pair of vents sits: clear of a fin on top and one on the outside
const SIDES = [-LEAN, LEAN];
const CORE = 0.76;               // radius of the hot core, as a share of the body's

/** Half the width of a NACA duct, as a share of its widest, from its lip at the back (0) to its point (1). */
const NACA = [1, 0.93, 0.78, 0.62, 0.48, 0.39, 0.32, 0.24, 0.17, 0.08];
const nacaWidth = (t) => {
  const i = clamp(t, 0, 1) * (NACA.length - 1), k = Math.min(NACA.length - 2, Math.floor(i));
  return lerp(NACA[k], NACA[k + 1], i - k);
};

/**
 * The openings and moving panels of each design. room: the length there is to fill; r: the body's radius.
 * An opening is { x: its front edge, back from the front of the room, angle, l, w: length and width, shape? }.
 * A panel covers one opening, or `slats` of them share it. How it opens, one of:
 *   swing  radians it turns through, outwards if positive, about its front edge unless it is hinged at the back
 *   slide  how far back it slides, in lengths of itself
 *   part   it is split down the middle, and the halves slide apart round the body
 */
const DESIGNS = {
  vents: (room, r) => ({ part: true, metal: 'cone', openings: SIDES.map((angle) => ({ x: 0, angle, l: Math.min(1.35, room), w: r * 0.74, shape: 'naca' })) }),
  louvres: (room, r) => ({ swing: 0.7, metal: 'dark', slats: 6, openings: SIDES.map((angle) => ({ x: 0, angle, l: Math.min(1.4, room), w: r * 0.85 })) }),
  gills: (room, r) => ({ slide: 1.1, metal: 'cone', openings: SIDES.flatMap((angle) => [0, 1, 2, 3].map((i) => ({ x: i * 0.33, angle, l: 0.16, w: r * 0.8, shape: 'slit' }))) }),
  // Eight round the engine, spaced so that none of them is on a fin.
  shutters: (room, r) => ({ swing: 0.6, metal: 'paint', openings: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ x: room - 0.6, angle: i * 45 - 157.5, l: 0.5, w: r * 0.66 })) }),
  spray: (room, r) => ({ swing: -0.62, hingeBack: true, metal: 'cone', bar: true, openings: SIDES.flatMap((angle) => [0, 1].map((i) => ({ x: i * 0.6, angle, l: 0.44, w: r * 0.66 }))) }),
  bleed: (room, r) => ({ swing: 1.15, metal: 'cone', pipe: true, openings: SIDES.flatMap((angle) => [0, 1, 2].map((i) => ({ x: i * 0.43, angle, l: 0.28, w: r * 0.5 }))) }),
  twostage: (room, r) => ({ part: true, metal: 'cone', openings: SIDES.flatMap((angle) => [0, 0.75].map((x) => ({ x, angle, l: 0.62, w: r * 0.56, shape: 'naca' }))) }),
  seawater: (room, r) => ({ swing: 0.6, metal: 'cone', slats: 2, pipe: true, openings: SIDES.flatMap((angle) => [0, 0.72].map((x) => ({ x, angle, l: 0.56, w: r * 0.62 }))) }),
  // Four, clear of the fins like the shutters.
  cowlflaps: (room, r) => ({ swing: 0.42, metal: 'paint', openings: [-133, -LEAN, LEAN, 133].map((angle) => ({ x: 0, angle, l: Math.min(0.95, room), w: r * 1.05 })) }),
  radiator: (room, r) => ({ swing: 0.95, metal: 'chrome', slats: 10, openings: SIDES.map((angle) => ({ x: 0, angle, l: Math.min(1.4, room), w: r * 0.6 })) }),
  coldplate: (room, r) => ({ slide: 1.05, metal: 'chrome', openings: SIDES.flatMap((angle) => [-13, 13].flatMap((off) => [0, 1, 2, 3].map((i) => ({ x: i * 0.32, angle: angle + off, l: 0.15, w: r * 0.36 })))) }),
  rattle: (room, r) => ({ swing: 0.8, metal: 'rust', loose: true, openings: SIDES.flatMap((angle) => [[0, 0.34, 0.72, 0], [0.42, 0.22, 0.5, 4], [0.72, 0.4, 0.62, -5]]
    .map(([x, l, w, off]) => ({ x, angle: angle + off, l, w: r * w }))) }),
};

/**
 * Where a cooler's vents go on an engine. from, to: the ends of the room for them along the engine.
 * Null for no vents.
 * @returns {any}
 */
export function ventLayout(cooler, from, to, r) {
  const make = DESIGNS[cooler];
  if (!make) return null;
  const room = to - from, design = make(room, r);
  // A short engine room shortens the lot, rather than running vents into the nozzle.
  const deepest = Math.max(...design.openings.map((o) => o.x + o.l)), fit = Math.min(1, room / deepest);
  const openings = design.openings.map((o) => ({ ...o, front: to - o.x * fit, l: o.l * fit }));
  return { ...design, cooler, from, to, openings };
}

/** The corners of an opening: [distance back from its front edge, distance round from its middle]. */
function outline({ l, w, shape }) {
  if (shape === 'naca') {
    const side = Array.from({ length: 19 }, (_, i) => [l * (1 - i / 18), nacaWidth(i / 18) * w / 2]);
    return [...side, ...side.map(([x, z]) => [x, -z]).reverse()];
  }
  if (shape === 'slit') {                    // swept back at both ends, like a gill
    const arc = Array.from({ length: 13 }, (_, i) => { const t = i / 6 - 1; return [l * 0.9 * t * t, t * w / 2]; });
    return [...arc, ...arc.map(([x, z]) => [x + l * (1 - 0.6 * (2 * z / w) ** 2), z]).reverse()];
  }
  return [[0, -w / 2], [0, w / 2], [l, w / 2], [l, -w / 2]];
}

/**
 * Cuts the openings out of an engine's painted canvas (podFactory.js paintPart), which is the body unrolled with
 * its top three quarters of the way across. The material needs an alphaTest.
 * along(x): how far down the canvas a place on the engine is, 0 to 1.
 */
export function cutVents(g, layout, radius, along) {
  const { width: W, height: H } = g.canvas, round = W / (2 * Math.PI);
  g.save();
  g.globalCompositeOperation = 'destination-out';
  g.fillStyle = '#000';
  for (const o of layout.openings) {
    const r = radius(o.front - o.l / 2), middle = 0.75 * W + degToRad(o.angle) * round;
    for (const wrap of [-W, 0, W]) {
      g.beginPath();
      for (const [x, z] of outline(o)) g.lineTo(middle + wrap + z / r * round, along(o.front - x) * H);
      g.closePath();
      g.fill();
    }
  }
  g.restore();
}

/* ---------- Shapes ---------- */

/** Wraps a flat shape (x along, y up, z round) onto the body at an angle. The body's radius can change along it. */
function wrap(geo, radius, x, angle) {
  const pos = geo.attributes.position, turn = degToRad(angle);
  for (let i = 0; i < pos.count; i++) {
    const along = x + pos.getX(i), r = radius(along), a = turn + pos.getZ(i) / r, out = r + pos.getY(i);
    pos.setXYZ(i, along, out * Math.cos(a), out * Math.sin(a));
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * A panel l long and w wide, curved to a body of radius r, hinged at x = 0 and lying back from there.
 * half: -1 or 1 for only the left or right half of it, 0 for all of it.
 */
function panel({ l, w, shape }, r, thick, half = 0) {
  const geo = new THREE.BoxGeometry(l, thick, w, shape === 'naca' ? 18 : 1, 1, 6).translate(-l / 2, thick / 2, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), z = half ? (pos.getZ(i) + half * w / 2) / 2 : pos.getZ(i);
    if (shape === 'naca') z *= nacaWidth(1 + x / l);
    if (shape === 'slit') { const t = 2 * z / w; x = x * (1 - 0.6 * t * t) - l * 0.9 * t * t; }     // as in outline()
    const out = r + pos.getY(i);
    pos.setXYZ(i, x, out * Math.cos(z / r) - r, out * Math.sin(z / r));
  }
  geo.computeVertexNormals();
  return geo;
}

/** A raised rim round an opening. */
function rim(o, radius, thick) {
  const points = outline(o).map(([x, z]) => new THREE.Vector3(-x, 0, z));
  const path = new THREE.CurvePath();
  points.forEach((p, i) => path.add(new THREE.LineCurve3(p, points[(i + 1) % points.length])));
  const geo = new THREE.TubeGeometry(/** @type {any} */ (path), o.shape ? 44 : 32, thick, 4, true);
  return wrap(geo, radius, o.front, o.angle);
}

/** Dark ribs round the core, so it reads as machinery and not as a lamp. Shared by every engine. */
const ribs = (() => {
  const canvas = document.createElement('canvas');
  canvas.width = 32; canvas.height = 64;
  const g = canvas.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, 32, 64);
  g.fillStyle = 'rgba(0,0,0,0.62)';
  g.fillRect(0, 0, 32, 20);
  g.fillStyle = 'rgba(0,0,0,0.45)';
  g.fillRect(0, 0, 5, 64);
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(12, 9);
  return map;
})();

/** Which faces of a panel the glow lights: the left half is the side facing the core, the right half the rest. */
const lit = (() => {
  const canvas = document.createElement('canvas');
  canvas.width = 8; canvas.height = 2;
  const g = canvas.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, 4, 2);
  g.fillStyle = '#222';
  g.fillRect(4, 0, 4, 2);
  return new THREE.CanvasTexture(canvas);
})();

/** Marks the faces of a panel for `lit`: its underside, or for a door that opens inwards both sides. */
function lightFaces(geo, inwards) {
  const { normal, uv } = geo.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, normal.getY(i) < -0.5 || (inwards && normal.getY(i) > 0.5) ? 0.25 : 0.75, 0.5);
}

/** A soft round spot, for the light that spills out. Shared by every engine. */
const haze = (() => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d'), fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, '#fff');
  fade.addColorStop(0.4, '#777');
  fade.addColorStop(1, '#000');
  g.fillStyle = fade;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
})();

/* ---------- Glow ---------- */

const GLOW = [[0, 0x000000], [0.25, 0x5a0a02], [0.55, 0xe03606], [0.8, 0xff8a1e], [1, 0xffd890]].map(([at, c]) => /** @type {[number, THREE.Color]} */ ([at, new THREE.Color(c)]));
/** The colour of metal this hot: 0 dark, then dull red, orange and nearly white at 1. */
function glowColor(heat, out) {
  const k = Math.max(1, GLOW.findIndex(([at]) => at >= heat)), [a, from] = GLOW[k - 1], [b, to] = GLOW[k];
  return out.lerpColors(from, to, (heat - a) / (b - a));
}

/* ---------- The model ---------- */

const WAVE = 0.7;                // how far the last panel of a row trails the first, in whole openings
const _at = new THREE.Matrix4(), _turn = new THREE.Matrix4(), _color = new THREE.Color();

/**
 * Builds an engine's vents. radius(x): the body's radius there. metals: { dark, cone, rust, chrome, paint },
 * the pod factory's materials. Four draw calls an engine: the core, the rims, the panels (one more if they are split) and the haze.
 * Returns { group, mouths, steams, set }: mouths are the middles of the openings, for smoke, steams is whether
 * fuel is sprayed into them, and
 * set(open, glow, shake, time) moves the panels (0 shut to 1 open, a little over for a bounce), lights the inside (0 cold to 1 white hot) and
 * makes the panels flutter (shake, 0 to 1).
 */
export function buildVents(layout, radius, metals) {
  const group = new THREE.Group();
  const { openings, swing = 0, slide = 0, part = false, slats = 0, hingeBack = false, loose = false, from, to } = layout;
  const middle = radius((from + to) / 2);

  const coreMaterial = new THREE.MeshStandardMaterial({ color: 0x2b2725, metalness: 0.5, roughness: 0.7, emissive: 0x000000, emissiveMap: ribs });
  const core = new THREE.Mesh(new THREE.CylinderGeometry(middle * CORE, middle * CORE, to - from + 0.5, 20, 1, true).rotateZ(-Math.PI / 2), coreMaterial);
  core.position.x = (from + to) / 2;
  core.userData.noShadow = true;
  group.add(core);

  // Everything that stays put, in one piece.
  const fixed = openings.map((o) => rim(o, radius, o.shape === 'slit' ? 0.02 : 0.026));
  const bolt = (geo, x, angle) => fixed.push(wrap(geo, radius, x, angle));
  if (layout.bar) for (const angle of SIDES) {
    // The spray bar, with a nozzle aimed into each door.
    const front = openings[0].front + 0.06, long = front - from;
    bolt(new THREE.CylinderGeometry(0.028, 0.028, long, 8).rotateZ(Math.PI / 2).translate(-long / 2, 0.07, 0), front, angle + Math.sign(angle) * 26);
    for (const o of openings.filter((v) => v.angle === angle)) bolt(new THREE.CylinderGeometry(0.024, 0.024, 0.24, 6).rotateX(Math.PI / 2).translate(-0.08, 0.07, 0), o.front, angle + Math.sign(angle) * 17);
  }
  if (layout.pipe) for (const angle of SIDES) {
    // The bleed pipe that feeds the doors, down the side nearer the top.
    const front = to + 0.1, long = front - from;
    bolt(new THREE.CylinderGeometry(0.05, 0.05, long, 10).rotateZ(Math.PI / 2).translate(-long / 2, 0.05, 0), front, angle - Math.sign(angle) * 23);
  }
  const frame = new THREE.Mesh(mergeGeometries(fixed), layout.bar || layout.pipe ? metals.chrome : metals.dark);
  fixed.forEach((g) => g.dispose());
  frame.userData.noShadow = true;
  group.add(frame);

  // The panels: copies of one shape, each on its own hinge, so they are drawn together.
  const hinges = [];
  for (const o of openings) {
    const each = o.l / (slats || 1);
    for (let i = 0; i < (slats || 1); i++) {
      const x = o.front - (i + (hingeBack ? 1 : 0)) * each, r = radius(x);
      // A slight taper in the body tips the panel, so that it lies flush.
      const slope = Math.atan((r - radius(x - each * (hingeBack ? -1 : 1))) / each) * (hingeBack ? -1 : 1);
      const matrix = new THREE.Matrix4().makeTranslation(x, 0, 0)
        .multiply(_turn.makeRotationX(degToRad(o.angle))).multiply(_turn.makeTranslation(0, r, 0)).multiply(_turn.makeRotationZ(slope));
      if (loose) matrix.multiply(_turn.makeScale(o.l / openings[0].l, 1, o.w / openings[0].w));
      hinges.push(matrix);
    }
  }
  const o = openings[0], long = o.l / (slats || 1), inwards = swing < 0;
  const panelMaterial = metals[layout.metal].clone();
  panelMaterial.emissiveMap = lit;
  const panels = (part ? [-1, 1] : [0]).map((half) => {
    // Slats overlap a little, like tiles. Doors that open inwards are a touch smaller than their hole.
    const geo = panel({ ...o, l: long * (slats ? 1.12 : inwards ? 0.97 : 1.03), w: o.w * (inwards ? 0.96 : 1.03) }, radius(o.front - o.l / 2), 0.025, half);
    if (inwards) geo.translate(0, -0.02, 0);
    if (slide || part) geo.translate(0, 0.012, 0);                    // over the paint as it slides
    if (hingeBack) {
      geo.scale(-1, 1, 1).index.array.reverse();                       // mirrored, so its faces are turned round again
      geo.computeVertexNormals();
    }
    lightFaces(geo, inwards);
    const mesh = new THREE.InstancedMesh(geo, panelMaterial, hinges.length);
    mesh.frustumCulled = false;
    mesh.userData.half = half;
    group.add(mesh);
    return mesh;
  });

  // Light spilling out over the bodywork. Not drawn while there is none.
  const spots = SIDES.map((angle) => {
    const own = openings.filter((o) => Math.abs(o.angle - angle) < 30), back = Math.min(...own.map((o) => o.front - o.l)), front = Math.max(...own.map((o) => o.front));
    const long = (front - back) * 1.5;
    return wrap(new THREE.PlaneGeometry(long, middle * 1.5, 1, 8).rotateX(-Math.PI / 2).translate(-long / 2, 0.09, 0), radius, (front + back + long) / 2, angle);
  });
  const spill = new THREE.Mesh(mergeGeometries(spots), new THREE.MeshBasicMaterial({ map: haze, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false }));
  spots.forEach((g) => g.dispose());
  spill.visible = false;
  group.add(spill);

  const mouths = openings.map((o) => {
    const x = o.front - o.l / 2, a = degToRad(o.angle), r = radius(x) + 0.1;
    return new THREE.Vector3(x, r * Math.cos(a), r * Math.sin(a));
  });

  const perSide = hinges.length / (openings.length / openings.filter((v) => v.angle === openings[0].angle).length);
  /** How far open one panel is. They go one after another from the front, so opening runs down the row like a wave. */
  function openness(i, open) {
    // The scrap ones each stick at a different place, and one never shuts.
    if (loose) return clamp(open * (1.25 - 0.3 * (i % 3)) + (i % 3 === 1 ? 0.12 : 0), 0, 1.1);
    const late = perSide > 1 ? (i % perSide) / (perSide - 1) : 0;
    return clamp(open * (1 + WAVE) - WAVE * late, 0, Math.max(1, open));
  }

  let shown = -1;
  function set(open, glow, shake = 0, time = 0) {
    if (shake || Math.abs(open - shown) > 0.002) {
      shown = shake ? -1 : open;
      for (const mesh of panels) {
        hinges.forEach((hinge, i) => {
          const own = openness(i, open), flutter = shake * (loose ? 0.16 : 0.05 * own) * Math.sin(time * 41 + i * 2.3);
          if (part) _at.multiplyMatrices(_turn.makeRotationX(mesh.userData.half * own * o.w * 0.52 / middle), hinge);
          else if (slide) _at.multiplyMatrices(hinge, _turn.makeTranslation(-own * slide * long, 0, 0));
          else _at.multiplyMatrices(hinge, _turn.makeRotationZ(own * swing * (hingeBack ? 1 : -1) - flutter));
          mesh.setMatrixAt(i, _at);
        });
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
    const heat = clamp(glow, 0, 1);
    glowColor(heat, _color);
    coreMaterial.emissive.copy(_color).multiplyScalar(1.7);
    panelMaterial.emissive.copy(_color).multiplyScalar(0.75 * Math.min(1, open));     // lit up from inside
    const light = heat * Math.min(1, open) * 0.42;
    spill.visible = light > 0.03;
    spill.material.color.copy(_color);
    spill.material.opacity = light;
  }
  set(0, 0);
  return { group, mouths, set, steams: !!layout.bar };
}
