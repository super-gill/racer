/**
 * Renderer, camera, lights and the static world: ground, track surface, walls, scenery, rocks,
 * ramps and the start gantry. The world is built for the loaded track (track.js), dressed with that
 * track's look (tracks.js), and rebuilt whenever another track is loaded (ensureWorld).
 */
import * as THREE from 'three';
import { WALL_PLATEAU, SAMPLE_SPACING } from '../shared/config.js';
import { track, trackInfo, routes, shortcuts, crossings, nearestGlobal, onOtherRoute, onCrossingRoad, insideRoute, nearestOnRoute, mainIndexFor, obstacles, ramps, heatAt, N, startIndex, finishIndex, wallAt, openCourse, courseLo, courseHi, indexDelta, faults, gates, pitLane, pitBox, pitLimiter } from '../shared/track.js';
import { lerp, randRange, seededRandom } from '../shared/utils.js';
import { LIGHTS } from '../shared/race.js';
import { buildHazards } from './hazardView.js';
import { buildTrackMarks } from './trackMarks.js';
import { quality, pixelRatio, onQuality } from './quality.js';
import { buildLandmarks, buildRunways } from './landmarks.js';

export const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.domElement.id = 'view';
renderer.setPixelRatio(pixelRatio());
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.body.prepend(renderer.domElement);

export const scene = new THREE.Scene();
const sky = scene.background = new THREE.Color();
const fog = scene.fog = new THREE.Fog(0xffffff, 260, 950);
const clearAir = { near: 260, far: 950, end: 3000 };       // the loaded track's: where the haze starts, where it hides all, and where drawing stops

const NEAR = 1;
let back = 0, closeUp = null;

function setReach() {
  fog.near = clearAir.near + back;
  fog.far = clearAir.far + back;
  camera.near = closeUp ?? NEAR + back / 4;       // from far off, drawing starts far off too, or the road flickers through what lies on it
  camera.far = clearAir.end + back;
  camera.updateProjectionMatrix();
}

/** The haze starts this many units further off: for a camera a long way back from what it films. 0: as in a race. */
export function standBack(units) { if (units !== back) { back = units; setReach(); } }

/** Draws things from this near on, for a camera in among them, or null: as usual. */
export function drawFrom(near) { closeUp = near; setReach(); }

export const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 1, 3000);

const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1.0);
scene.add(hemi);
export const sun = new THREE.DirectionalLight(0xffffff, 2.4);
sun.castShadow = true;
sun.shadow.mapSize.setScalar(quality().shadow);
Object.assign(sun.shadow.camera, { left: -130, right: 130, top: 130, bottom: -130, near: 10, far: 450 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.6;
scene.add(sun, sun.target);

// Shadows are only worked out for so far round what you look at. They thin out towards there: cut off, they drew a line
// across the canyon walls down the road, which ran on ahead of you.
THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace('return shadow;', `
    vec2 fromMiddle = abs( shadowCoord.xy - 0.5 ) * 2.0;
    return mix( shadow, 1.0, smoothstep( 0.7, 1.0, max( fromMiddle.x, fromMiddle.y ) ) );`);

let worldRandom = seededRandom(1977);
const worldRange = (a, b) => a + (b - a) * worldRandom();

/** Everything built for the current track. Emptied and rebuilt when the track changes. */
const world = new THREE.Group();
scene.add(world);
/** The loaded track's look (colours and set dressing, see tracks.js). */
let look = null;
const add = (obj) => { world.add(obj); return obj; };

/** On Low only the machines cast shadows: the scenery's are most of the work. */
function sceneryShadows() {
  const on = quality().scenery;
  world.traverse((o) => {
    o.userData.casts ??= o.castShadow;
    o.castShadow = on && o.userData.casts;
  });
}

onQuality(() => {
  renderer.setPixelRatio(pixelRatio());
  sun.shadow.mapSize.setScalar(quality().shadow);
  sun.shadow.map?.dispose();        // made again at the new size
  sun.shadow.map = null;
  sceneryShadows();
});

/** Procedural speckled texture, drawn on a canvas. Gives the eye something to judge speed by. */
function makeSpeckleTexture({ size = 256, base, speckles, streaks = 0, streak = '#5a3a22', edgeBands = false, band = '#5b3b22', repeat = 1 }) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  const wrapped = (at, r) => (at < r ? [0, size] : at > size - r ? [0, -size] : [0]);
  g.fillStyle = base;
  g.fillRect(0, 0, size, size);
  for (const [color, count, maxR] of speckles) {
    g.fillStyle = color;
    for (let i = 0; i < count; i++) {
      g.globalAlpha = 0.12 + Math.random() * 0.35;
      const x = Math.random() * size, y = Math.random() * size, r = 0.5 + Math.random() * maxR;
      // One that hangs over an edge carries on at the opposite one, so no seam shows.
      for (const dx of wrapped(x, r)) for (const dy of wrapped(y, r)) {
        g.beginPath();
        g.arc(x + dx, y + dy, r, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  g.strokeStyle = streak;
  for (let i = 0; i < streaks; i++) {          // long marks along the racing direction
    g.globalAlpha = 0.05 + Math.random() * 0.12;
    g.lineWidth = 1 + Math.random() * 3;
    const x = Math.random() * size, bow = randRange(-2.5, 2.5);
    // Ends where it began, and heading the same way, or every mark would break off where the texture repeats.
    g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + bow, size / 3, x - bow, size * 2 / 3, x, size); g.stroke();
  }
  if (edgeBands) {                             // darker shoulders at the track edges
    g.globalAlpha = 0.35;
    g.fillStyle = band;
    g.fillRect(0, 0, size * 0.05, size);
    g.fillRect(size * 0.95, 0, size * 0.05, size);
  }
  g.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return tex;
}

const GROUND_SQUARE = 80;

function buildGround() {
  // Big enough for the whole track with room to spare all round (a sprint runs for kilometres).
  const xs = track.pts.map((p) => p.x), ys = track.pts.map((p) => p.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  // ...and out to where the haze hides its edge.
  const room = 2 * Math.max(1200, look.fogFar);
  const size = Math.max(4000, maxX - minX + room, maxY - minY + room);
  // In squares, not one sheet: across triangles kilometres long a graphics card works depths out so roughly that the
  // ground came up through the road right in front of the cockpit.
  const squares = Math.ceil(size / GROUND_SQUARE);
  const tex = makeSpeckleTexture({ ...look.ground, repeat: 300 * size / 4000 });
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size, squares, squares).rotateX(-Math.PI / 2),
    // Pushed back in depth as well as down, or it shows through the road in the distance.
    new THREE.MeshStandardMaterial({ map: tex, roughness: 1, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 40 }));
  mesh.position.set((minX + maxX) / 2, -0.02, (minY + maxY) / 2);
  mesh.receiveShadow = true;
  add(mesh);
}

const trackTexture = () => makeSpeckleTexture({ ...look.surface, streaks: 40, edgeBands: true });

/**
 * The driving surface of one route. A closed route gets one extra row to close the loop with continuous UVs.
 * rows: optional [from, to] sample range, to lay a patch (salt crust) over part of a route.
 * fade(sample, lateral): how solid the surface is there, 0 to 1, for one that thins out into what it lies on.
 * step: about how far apart, across it, that is asked.
 */
function buildTrackSurface(route, tex, { rows: range = null, lift = 0, transparent = false, material = null, edges = null, layer = 0, uScale = 0, fade = null, step = 8 } = {}) {
  // Across the route from one edge to the other: wall to wall, unless edges(i) gives [lo, hi] laterals.
  const across = edges ?? ((i) => [-route.edgeN[i], route.edgeP[i]]);
  const n = route.count;
  const [from, to] = range ?? [0, route.closed ? n : n - 1];
  const rows = to - from + 1;
  // A wide surface (an open course's rough ground) is cut into columns about 8 units wide: one quad
  // across 150 units as slivers 4 units long draws dark lines along their edges on some GPUs.
  let widest = 0;
  for (let r = 0; r < rows; r++) { const [lo, hi] = across((from + r) % n); widest = Math.max(widest, hi - lo); }
  const cols = Math.max(1, Math.ceil(widest / step));
  const positions = [], normals = [], uvs = [], colors = [], indices = [];
  const y = (route.closed ? 0.03 : 0.035) + lift;   // shortcuts sit a hair above, so their mouths don't flicker
  for (let r = 0; r < rows; r++) {
    const i = from + r;
    const p = route.pts[i % n];
    const v = (p.dist + (i >= n ? route.length : 0)) / 16;
    const [lo, hi] = across(i % n);
    for (let c = 0; c <= cols; c++) {
      const lat = lo + (hi - lo) * c / cols;
      positions.push(p.x + p.nx * lat, y, p.y + p.ny * lat);
      normals.push(0, 1, 0);
      // uScale: texture repeats every 1 / uScale units across (so it isn't stretched); otherwise edge to edge.
      uvs.push(uScale ? lat * uScale : c / cols, v);
      if (fade) colors.push(1, 1, 1, fade(i, lat));
    }
    if (r < rows - 1) {
      for (let c = 0; c < cols; c++) {
        const a = r * (cols + 1) + c, b = a + cols + 1;
        indices.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  if (fade) { geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4)); transparent = true; }
  const mesh = new THREE.Mesh(geo, material ?? new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, side: THREE.DoubleSide, transparent, depthWrite: !transparent }));
  if (fade) mesh.material.vertexColors = true;
  // Surfaces laid over each other (an open course's road over its rough ground): a depth offset per layer,
  // as a lift alone flickers in stripes at a distance.
  if (layer) Object.assign(mesh.material, { polygonOffset: true, polygonOffsetFactor: -layer, polygonOffsetUnits: -4 * layer });
  mesh.receiveShadow = true;
  add(mesh);
}

const clamp01 = (u) => Math.max(0, Math.min(1, u));

/**
 * A fade for a shortcut's or the pit lane's surface: it thins out over the main road's edge, so the two run into each
 * other instead of the one lying across the other as a strip with square ends.
 */
const intoTheRoad = (route) => (i, lat) => {
  const p = route.pts[i];
  const q = nearestOnRoute(track, p.x + p.nx * lat, p.y + p.ny * lat, mainIndexFor(route, i), 60);
  const inside = wallAt(track, q.index, Math.sign(q.lateral)) - Math.abs(q.lateral);
  return 1 - clamp01((inside - 1) / 5);
};

/** The same scatter between 0 and 1 every time for a sample and a lateral, to break up an edge. */
const ragged = (i, lat) => Math.abs(Math.sin(i * 12.9898 + Math.round(lat) * 78.233) * 43758.5453) % 1;

/** Builds a mesh from rows of points; neighbouring rows and columns become quads. */
function stripGeometry(rows, colorFor) {
  const cols = rows[0].length;
  const positions = [], colors = [], indices = [];
  const c = new THREE.Color();
  rows.forEach((row, r) => {
    row.forEach((v, col) => {
      positions.push(v.x, v.y, v.z);
      colorFor(v, col, c);
      colors.push(c.r, c.g, c.b);
      if (r < rows.length - 1 && col < cols - 1) {
        const a = r * cols + col, b = a + 1, d = a + cols, e = d + 1;
        indices.push(a, d, b, b, d, e);
      }
    });
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** A route longer than this many samples has its road and walls built in pieces of LONG_CHUNK, for drawing speed. */
const LONG_ROUTE = 1500, LONG_CHUNK = 60;

/** How many times over the wall's ups and downs fit a route: the full count would crowd into teeth on a short cut. */
const waves = (route) => (route === track ? 1 : Math.min(1, route.length / 2900));

/** Wall height varies smoothly along a route. Whole-number frequencies keep the main track seamless at the start line. */
function wallHeight(route, i, side) {
  const u = (i / route.count) * Math.PI * 2 * waves(route);
  return (10 + 5 * Math.sin(u * 7 + side * 1.7) + 3 * Math.sin(u * 23 + side)) * (look.wallScale ?? 1);
}

/** Full width of the canyon rim, from the wall foot back down to the desert floor. */
const RIM_WIDTH = 9 + WALL_PLATEAU;

/**
 * How far out from a wall foot the rock can go before it reaches another route's driving surface.
 * Where a shortcut runs beside the main track, the rock between them narrows to a ridge; where it
 * opens out of the main track there is no rock at all. The same goes for the other branch at a
 * crossroads. i: the sample p is on the route.
 */
function rimReach(route, i, side, width = RIM_WIDTH) {
  const p = route.pts[i];
  for (let d = 0; d <= width; d += 1.5) {
    const off = wallAt(route, i, side) + d;
    const x = p.x + p.nx * side * off, y = p.y + p.ny * side * off;
    if (onOtherRoute(x, y, route, 0.5)) return d;
    if (route === track && crossings.length && onCrossingRoad(x, y, i, -0.5, 30)) return d;
  }
  return width;
}

/** Rock thinner than this is left out. */
const THINNEST = 1.5;

/**
 * rimReach all along one side of a route, evened out so a ridge between two roads has a smooth crest and not a row of
 * teeth. Never further out than rimReach says, and no gap moves. keep(sample): false where there is no wall at all.
 * Gives { reach, rock, toEnd } for every sample: reach is how wide to draw the rock, which on the inside of a tight bend
 * is less than there is room for (rock), or it would fold over itself. toEnd: samples to the end of the stretch, up to 6.
 */
function rimLine(route, side, keep) {
  const n = route.count, SPAN = 6;
  const raw = Array.from({ length: n }, (_, i) => (keep(i) ? rimReach(route, i, side) : 0));
  const at = (i) => (route.closed ? (i + n) % n : i);
  const wall = (i) => (raw[at(i)] ?? 0) >= THINNEST;
  // The samples round one that are in the same stretch of wall.
  const round = (list, i) => {
    const near = [list[i]];
    for (const way of [-1, 1]) for (let k = 1; k <= SPAN && wall(i + way * k); k++) near.push(list[at(i + way * k)]);
    return near;
  };
  // To the middle of the bend it is on the inside of, at most.
  const bend = (i) => {
    const a = route.pts[at(i - 3)], b = route.pts[at(i + 3)];
    if (!a || !b) return Infinity;
    const turn = side * Math.atan2(Math.sin(b.angle - a.angle), Math.cos(b.angle - a.angle));
    return turn > 0.01 ? Math.max(4, 6 * SAMPLE_SPACING / turn - wallAt(route, i, side) - 2) : Infinity;
  };
  const even = (list) => {
    const least = list.map((reach, i) => (wall(i) ? Math.min(...round(list, i)) : 0));
    return (i) => { const near = round(least, i); return near.reduce((a, b) => a + b, 0) / near.length; };
  };
  const rock = even(raw), width = even(raw.map((reach, i) => Math.min(reach, bend(i))));
  return raw.map((_, i) => {
    if (!wall(i)) return { reach: 0, rock: 0, toEnd: 0 };
    let toEnd = 0;                                    // samples to the nearer end of this stretch, as far as it matters
    while (toEnd < SPAN && wall(i - toEnd) && wall(i + toEnd)) toEnd++;
    return { reach: width(i), rock: rock(i), toEnd };
  });
}

/** Wall colour by height: banded rock, lighter on top of the rim (column 3). */
function strata(v, col, out) {
  const band = 0.5 + 0.5 * Math.sin(v.y * 1.25 + Math.sin(v.x * 0.02) * 1.5);
  const [lr, lg, lb] = look.wallLow, [hr, hg, hb] = look.wallHigh;
  if (col === 3) out.setRGB(...look.wallTop, THREE.SRGBColorSpace);
  else out.setRGB(lerp(lr, hr, band), lerp(lg, hg, band), lerp(lb, hb, band), THREE.SRGBColorSpace);
}

/** keep(sample, side): false where another builder draws the edge.
 * @param {any} route @param {{ keep?: (i: number, side: number) => boolean }} [options] */
function buildCanyonWalls(route, { keep = () => true } = {}) {
  const ends = [];
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, side: THREE.DoubleSide });
  const n = route.count;
  const last = route.closed ? n : n - 1;
  for (const side of [-1, 1]) {
    // The wall runs in stretches: it stops wherever another route opens out of this one.
    let rows = [];
    let begins = true;                                // the strip being built begins a stretch, rather than carrying one on
    const closeOff = (row) => row.map((v) => new THREE.Vector3(v.x, 0, v.z));
    const flush = (keepLast = false) => {
      if (rows.length >= 2) {
        // An end face where a stretch begins or stops, or you would see in under the rock.
        const solid = [...(begins ? [closeOff(rows[0])] : []), ...rows, ...(keepLast ? [] : [closeOff(rows.at(-1))])];
        if (begins) ends.push({ row: rows[0], next: rows[1] });
        if (!keepLast) ends.push({ row: rows.at(-1), next: rows.at(-2) });
        const mesh = new THREE.Mesh(stripGeometry(solid, strata), material);
        mesh.castShadow = mesh.receiveShadow = true;
        add(mesh);
      }
      begins = !keepLast;
      rows = keepLast ? rows.slice(-1) : [];
    };
    const line = rimLine(route, side, (i) => keep(i, side));
    for (let i = 0; i <= last; i++) {
      const p = route.pts[i % n];
      const hw = wallAt(route, i % n, side);
      const { reach, rock, toEnd } = line[i % n];
      if (!reach) { flush(); continue; }
      // Lower where there is little room for rock, and down to a nose where a ridge between two roads runs out.
      const nose = lerp(0.4 + 0.1 * toEnd, 1, clamp01((rock - 8) / 12));
      const h = wallHeight(route, i % n, side) * Math.min(1, 0.4 + rock / RIM_WIDTH) * nose;
      const rim = h + 2 * Math.sin((i / n) * Math.PI * 2 * 41 * waves(route)) * Math.min(1, reach / 12);
      const at = (offset, y) => new THREE.Vector3(p.x + p.nx * side * offset, y, p.y + p.ny * side * offset);
      rows.push([
        at(hw, 0),                                        // wall foot at the track edge
        at(hw + Math.min(1.5, reach * 0.2), h * 0.55),    // slight lean back
        at(hw + Math.min(3, reach * 0.35), h),            // top of the wall face
        at(hw + reach - Math.min(6, reach * 0.3), rim),   // far side of the rim
        at(hw + reach, 0),                                // back down to the desert floor
      ]);
      if (n > LONG_ROUTE && rows.length > LONG_CHUNK) flush(true);   // in pieces, so those out of view aren't drawn
    }
    flush();
  }
  return { ends, material, shade: strata };
}

/**
 * Wall round the corner where one stretch takes over from another, at the mouth of a shortcut or a crossroads: each stops a
 * little short of it. The corner is where the two would meet if both ran straight on.
 */
function joinWalls(built) {
  const NEAR = 16;
  const all = built.flatMap(({ ends, material, shade }) => ends.map((end) => ({ ...end, material, shade })));
  const pairs = all.flatMap((a, k) => all.slice(k + 1).map((b) => ({ a, b })));
  for (const { a, b } of pairs) {
    const [p, q] = [a.row[0], b.row[0]], apart = p.distanceTo(q);
    if (apart > NEAR || apart < 0.01 || a.row.length !== b.row.length) continue;      // 0: where a lap's walls meet themselves
    const u = p.clone().sub(a.next[0]).normalize(), v = q.clone().sub(b.next[0]).normalize(), middle = p.clone().lerp(q, 0.5);
    const cross = u.x * v.z - u.z * v.x;
    const corner = p.clone().addScaledVector(u, Math.abs(cross) > 0.05 ? ((q.x - p.x) * v.z - (q.z - p.z) * v.x) / cross : Infinity);
    const shift = corner.distanceTo(middle) < NEAR ? corner.sub(middle) : new THREE.Vector3();
    const between = a.row.map((w, k) => w.clone().lerp(b.row[k], 0.5).add(shift));
    const mesh = add(new THREE.Mesh(stripGeometry([a.row, between, b.row], a.shade), a.material));
    mesh.castShadow = mesh.receiveShadow = true;
  }
}

/**
 * Scenery away from the track. mesas: flat-topped buttes. spoil: dark slag heaps and old chimney stacks.
 * mountains: a far ring of hazy peaks round an open lake bed.
 */
function buildScenery() {
  const material = new THREE.MeshStandardMaterial({ color: look.sceneryColor, flatShading: true, roughness: 0.95 });
  if (look.scenery === 'mountains' && !track.closed) {
    // A sprint: ranges of hazy peaks along both sides of the lake bed, all the way down.
    for (let i = 0; i < track.count; i += 18) {
      const p = track.pts[i];
      for (const side of [-1, 1]) {
        const d = worldRange(1100, 1500);
        const radius = worldRange(120, 260), height = worldRange(90, 260);
        const mesh = new THREE.Mesh(new THREE.ConeGeometry(radius, height, 6, 1), material);
        mesh.position.set(p.x + p.nx * side * d + worldRange(-60, 60), height / 2 - 4, p.y + p.ny * side * d);
        mesh.rotation.y = worldRange(0, Math.PI);
        add(mesh);
      }
    }
    return;
  }
  if (look.scenery === 'mountains') {
    // Beyond the furthest corner of a big circuit, so no foothill lands on the road.
    const from = Math.max(1250, Math.max(...track.pts.map((p) => Math.hypot(p.x, p.y))) + 400);
    for (let k = 0; k < 46; k++) {
      const a = (k / 46) * Math.PI * 2 + worldRange(-0.04, 0.04);
      const d = worldRange(from, from + 300);
      const radius = worldRange(120, 260), height = worldRange(90, 260);
      const mesh = new THREE.Mesh(new THREE.ConeGeometry(radius, height, 6, 1), material);
      mesh.position.set(Math.cos(a) * d, height / 2 - 4, Math.sin(a) * d);
      mesh.rotation.y = worldRange(0, Math.PI);
      add(mesh);
    }
    return;
  }
  const spoil = look.scenery === 'spoil';
  const stackMaterial = new THREE.MeshStandardMaterial({ color: 0x5a3f34, roughness: 0.8, flatShading: true });
  let placed = 0, stacks = 0;
  const reach = (openCourse ? trackInfo : track).halfWidth + RIM_WIDTH + 11;
  // A circuit sits in the middle of its scenery; a sprint has it down both sides, all the way along.
  const along = !track.closed;
  // A big circuit (Mesa Loop) needs the scenery spread over its own, wider ground, and more of it.
  const xs = track.pts.map((p) => p.x), zs = track.pts.map((p) => p.y);
  const box = trackInfo.look.wideScenery
    ? [Math.min(...xs) - 350, Math.max(...xs) + 350, Math.min(...zs) - 350, Math.max(...zs) + 350] : [-950, 950, -850, 950];
  const area = (box[1] - box[0]) * (box[3] - box[2]) / (1900 * 1800);
  const count = along ? Math.round(track.length / 30) : Math.round(80 * area), maxStacks = along ? 20 : 9;
  for (let tries = 0; tries < 3000 * Math.max(1, area) && placed < count; tries++) {
    let x = worldRange(box[0], box[1]), z = worldRange(box[2], box[3]);
    const radius = worldRange(12, 50);
    if (along) {
      const p = track.pts[Math.floor(worldRandom() * track.count)];
      const off = (worldRandom() < 0.5 ? -1 : 1) * (reach + radius + worldRange(0, 380));
      x = p.x + p.nx * off; z = p.y + p.ny * off;
    }
    if (nearestGlobal(x, z).distance < reach + radius) continue;
    if (spoil && stacks < maxStacks && worldRandom() < 0.2) {
      // A chimney stack from the old smelters.
      const h = worldRange(60, 120);
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(3, 4.5, h, 8), stackMaterial);
      stack.position.set(x, h / 2, z);
      stack.castShadow = true;
      add(stack);
      stacks++;
      continue;
    }
    const height = spoil ? worldRange(14, 45) : worldRange(18, 95);
    const mesh = new THREE.Mesh(spoil
      ? new THREE.ConeGeometry(radius * 1.2, height, 7, 1)
      : new THREE.CylinderGeometry(radius * worldRange(0.55, 0.9), radius, height, 7, 1), material);
    mesh.position.set(x, height / 2, z);
    mesh.rotation.y = worldRange(0, Math.PI * 2);
    mesh.castShadow = mesh.receiveShadow = true;
    add(mesh);
    placed++;
  }
}

/**
 * A still lake filling the inside of an oval (look.lake): flat water with a pale shore round it.
 * color: the water's. inset: how far inside the inner wall the shore starts.
 */
function buildLake() {
  const { lake } = look;
  if (!lake) return;
  // The infield is on the side the lap bends towards.
  const turn = track.pts.reduce((sum, p, i) => {
    const q = track.pts[(i + 1) % N];
    return sum + Math.atan2(Math.sin(q.angle - p.angle), Math.cos(q.angle - p.angle));
  }, 0);
  const side = Math.sign(turn);
  const pool = (inset, y, material) => {
    const points = track.pts.filter((_, i) => i % 4 === 0).map((p) => {
      const off = side * (track.halfWidth + inset);
      return new THREE.Vector2(p.x + p.nx * off, -(p.y + p.ny * off));
    });
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(points)).rotateX(-Math.PI / 2), material);
    mesh.position.y = y;
    mesh.receiveShadow = true;
    add(mesh);
  };
  pool(lake.inset, 0.02, new THREE.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 1 }));
  world.children.at(-1).userData.lake = true;
  pool(lake.inset + 10, 0.1, new THREE.MeshStandardMaterial({ color: lake.color, roughness: 0.12, metalness: 0.35 }));
}

function buildObstacles() {
  const material = new THREE.MeshStandardMaterial({ color: look.rock, flatShading: true, roughness: 0.9 });
  // On a marked track (trackMarks.js) the rubble is daubed with paint, bright enough to pick out before the jump.
  const daubed = trackInfo.marked ? new THREE.MeshStandardMaterial({ color: 0xb8893a, emissive: 0x4a3208, flatShading: true, roughness: 0.9 }) : material;
  for (const o of obstacles) {
    if (o.kind === 'wreck') { buildWreck(o); continue; }
    const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(o.radius, 0), o.kind === 'rubble' ? daubed : material);
    // Pillars stand tall; ramp rubble is low and squat, about as high as a pod can clear in a jump.
    const low = o.height < o.radius * 2;
    mesh.scale.set(1, low ? 0.55 : 1.8, 1);
    mesh.position.set(o.x, low ? o.radius * 0.3 : o.radius * 1.3, o.y);
    mesh.rotation.y = worldRange(0, Math.PI);
    mesh.castShadow = mesh.receiveShadow = true;
    add(mesh);
  }
}

/**
 * The start gantry over the line, and on a sprint a second one over the finish (the speed trap), plus
 * the painted lanes and the barriers at each end.
 */
function buildGates() {
  buildGate(track.pts[startIndex], 0xd8572a);
  buildLights(track.pts[startIndex]);
  if (track.closed) return;
  buildGate(track.pts[finishIndex], 0x2a7bd8, true);
  buildLanes();
  for (const i of [0, track.count - 1]) buildEndBarrier(track.pts[i]);
}

let lamps = [];
/** The starting lights: a row of lamps hung under the middle of the start gantry, facing the grid. */
function buildLights(p) {
  const middle = (wallAt(track, startIndex, 1) - wallAt(track, startIndex, -1)) / 2, group = new THREE.Group();
  group.position.set(p.x + p.nx * middle, 0, p.y + p.ny * middle);
  group.rotation.y = -p.angle;
  const housing = new THREE.Mesh(new THREE.BoxGeometry(1.8, 3, LIGHTS * 2.7 + 0.8), new THREE.MeshStandardMaterial({ color: 0x15110e, roughness: 0.7 }));
  housing.position.set(-0.4, 12.6, 0);
  housing.castShadow = true;
  group.add(housing);
  lamps = Array.from({ length: LIGHTS }, (_, i) => {
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.3, 20).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: LAMP_OFF, roughness: 0.4, emissive: LAMP_ON, emissiveIntensity: 0 }));
    lamp.position.set(-1.4, 12.6, (i - (LIGHTS - 1) / 2) * 2.7);
    group.add(lamp);
    return lamp;
  });
  add(group);
}
const LAMP_OFF = 0x2c0d0a, LAMP_ON = 0xff2a14;
/** How many of the starting lights are lit. */
export function showLights(count) {
  lamps.forEach((lamp, i) => {
    lamp.material.emissiveIntensity = i < count ? 1.6 : 0;
    lamp.material.color.set(i < count ? LAMP_ON : LAMP_OFF);
  });
}

/** For paint on the road: in front, in depth, of the surfaces that lie over each other under it. */
const PAINTED = { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -12 };

/** Lane lines down a sprint, dashed, from the grid to the finish (tracks.js lanes). */
function buildLanes() {
  const lanes = trackInfo.lanes ?? 0;
  if (lanes < 2) return;
  const hw = track.halfWidth, width = (hw * 2) / lanes;
  const geo = new THREE.PlaneGeometry(0.5, 6).rotateX(-Math.PI / 2);
  const dashes = [];
  for (let i = Math.max(0, startIndex - 14); i <= finishIndex; i += 3) {
    for (let k = 1; k < lanes; k++) dashes.push({ p: track.pts[i], lat: -hw + k * width });
  }
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0xf6f2ea, roughness: 0.8, ...PAINTED }), dashes.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  dashes.forEach(({ p, lat }, k) => {
    q.setFromAxisAngle(up, -p.angle + Math.PI / 2);
    m.compose(new THREE.Vector3(p.x + p.nx * lat, 0.05, p.y + p.ny * lat), q, one);
    mesh.setMatrixAt(k, m);
  });
  mesh.receiveShadow = true;
  add(mesh);
}

/** A wall of hazard-striped blocks across the end of a sprint. */
function buildEndBarrier(p) {
  const hw = track.halfWidth;
  const material = new THREE.MeshStandardMaterial({ color: 0xe8b02a, roughness: 0.7, flatShading: true });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2a2018, roughness: 0.8, flatShading: true });
  const blocks = Math.ceil((hw * 2 + 10) / 4);
  for (let k = 0; k < blocks; k++) {
    const lat = -hw - 5 + (k + 0.5) * ((hw * 2 + 10) / blocks);
    const block = new THREE.Mesh(new THREE.BoxGeometry(3, 3.2, 3.6), k % 2 ? dark : material);
    block.position.set(p.x + p.nx * lat, 1.6, p.y + p.ny * lat);
    block.rotation.y = -p.angle;
    block.castShadow = block.receiveShadow = true;
    add(block);
  }
}

/** A chequered line across the track with a gantry over it. trap: the finish, with speed trap lamps. */
function buildGate(p, bannerColor, trap = false) {
  // Wall to wall (an open course's walls can stand further out on one side than the other).
  const index = track.pts.indexOf(p);
  const lo = -wallAt(track, index, -1), hi = wallAt(track, index, 1);
  const hw = (hi - lo) / 2, mid = (hi + lo) / 2;
  p = { ...p, x: p.x + p.nx * mid, y: p.y + p.ny * mid };
  // Chequered line
  const canvas = document.createElement('canvas');
  canvas.width = 32; canvas.height = 256;
  const g = canvas.getContext('2d');
  for (let y = 0; y < 32; y++) for (let x = 0; x < 4; x++) {
    g.fillStyle = (x + y) % 2 ? '#1d140c' : '#f2e6d0';
    g.fillRect(x * 8, y * 8, 8, 8);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const line = new THREE.Mesh(new THREE.PlaneGeometry(4, hw * 2).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, ...PAINTED }));
  line.position.set(p.x, 0.06, p.y);
  line.rotation.y = -p.angle;
  line.receiveShadow = true;
  add(line);
  // Gantry
  const metal = new THREE.MeshStandardMaterial({ color: 0x4a3a30, metalness: 0.5, roughness: 0.6, flatShading: true });
  const banner = new THREE.MeshStandardMaterial({ color: bannerColor, roughness: 0.7 });
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(1.2, 16, 1.2), metal);
    post.position.set(p.x + p.nx * side * (hw + 1), 8, p.y + p.ny * side * (hw + 1));
    post.castShadow = true;
    add(post);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.4, hw * 2 + 3), banner);
  beam.position.set(p.x, 15, p.y);
  beam.rotation.y = -p.angle;
  beam.castShadow = true;
  add(beam);
  if (!trap) return;
  // Speed trap: timing lamps on posts either side of the line, just before it.
  const lamp = new THREE.MeshStandardMaterial({ color: 0xff3a2a, emissive: 0xff3a2a, emissiveIntensity: 1.2 });
  for (const side of [-1, 1]) {
    for (const back of [6, 24]) {
      const x = p.x - p.tx * back + p.nx * side * (hw + 3), z = p.y - p.ty * back + p.ny * side * (hw + 3);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.8, 5, 0.8), metal);
      post.position.set(x, 2.5, z);
      add(post);
      const head = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 1.2), lamp);
      head.position.set(x, 5.4, z);
      add(head);
    }
  }
}

/**
 * Jump ramps: a wedge of welded scrap plate across the track, rising to the lip, with a hazard-striped edge.
 * The rise matches the launch slope (jumpLaunch), so what you see is roughly the angle you leave at.
 */
function buildRamps() {
  const plate = new THREE.MeshStandardMaterial({ color: 0x6f5a48, metalness: 0.45, roughness: 0.65, flatShading: true });
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 16;
  const g = canvas.getContext('2d');
  for (let x = 0; x < 256; x += 16) { g.fillStyle = (x / 16) % 2 ? '#1d140c' : '#e8b02a'; g.beginPath(); g.moveTo(x, 16); g.lineTo(x + 8, 0); g.lineTo(x + 16, 0); g.lineTo(x + 8, 16); g.fill(); }
  const stripeTex = new THREE.CanvasTexture(canvas);
  stripeTex.colorSpace = THREE.SRGBColorSpace;
  const stripe = new THREE.MeshStandardMaterial({ map: stripeTex, roughness: 0.7 });
  for (const r of ramps) {
    const { length, rise } = r;
    const w = r.halfWidth - 0.3;
    // Wedge in ramp space: x along the track (lip at 0), y up, z across.
    const shape = new THREE.Shape([new THREE.Vector2(-length, 0), new THREE.Vector2(0, 0), new THREE.Vector2(0, rise)]);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: w * 2, bevelEnabled: false });
    geo.translate(0, 0, -w);
    const mesh = new THREE.Mesh(geo, plate);
    mesh.position.set(r.x, 0.03, r.y);
    mesh.rotation.y = -r.angle;
    mesh.castShadow = mesh.receiveShadow = true;
    add(mesh);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, w * 2), stripe);
    lip.position.set(r.x - r.tx * 0.25, rise + 0.03, r.y - r.ty * 0.25);
    lip.rotation.y = -r.angle;
    lip.castShadow = true;
    add(lip);
  }
}

/** Both ends of a stretch of wall built from rows, each with the row before it, for joinWalls. */
const endsOf = (rows) => [{ row: rows[0], next: rows[1] }, { row: rows.at(-1), next: rows.at(-2) }];

/**
 * Salt flats edges: a low bank of scraped-up salt instead of canyon walls, with red and white marker
 * posts along it so you can read the edge at speed. Still a wall to the physics.
 */
function buildBerms(route) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, side: THREE.DoubleSide });
  const shade = (v, col, out) => out.setRGB(...(col === 1 ? look.wallTop : col === 0 ? look.wallLow : look.wallHigh), THREE.SRGBColorSpace);
  const posts = [], ends = [];
  const n = route.count;
  const last = route.closed ? n : n - 1;
  for (const side of [-1, 1]) {
    let rows = [];
    const flush = () => {
      if (rows.length >= 2) { const mesh = add(new THREE.Mesh(stripGeometry(rows, shade), material)); mesh.receiveShadow = true; ends.push(...endsOf(rows)); }
      rows = [];
    };
    for (let i = 0; i <= last; i++) {
      const p = route.pts[i % n];
      const hw = wallAt(route, i % n, side);
      const reach = rimReach(route, i % n, side, 7);
      if (reach < THINNEST) { flush(); continue; }
      const crest = Math.min(1.6, reach / 2);
      const at = (offset, y) => new THREE.Vector3(p.x + p.nx * side * offset, y, p.y + p.ny * side * offset);
      rows.push([at(hw, 0), at(hw + crest, 2.6), at(hw + Math.min(7, reach), 0)]);
      if (i % 5 === 0 && i < n) posts.push({ x: p.x + p.nx * side * (hw + crest), z: p.y + p.ny * side * (hw + crest), red: (i / 5) % 2 === 0 });
    }
    flush();
  }
  const geo = new THREE.BoxGeometry(0.9, 4.5, 0.9).translate(0, 2.25, 0);
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.6 }), posts.length);
  const m = new THREE.Matrix4(), red = new THREE.Color(0xd8402a), white = new THREE.Color(0xf4f1ea);
  posts.forEach((post, k) => {
    mesh.setMatrixAt(k, m.makeTranslation(post.x, 1.6, post.z));
    mesh.setColorAt(k, post.red ? red : white);
  });
  mesh.castShadow = true;
  add(mesh);
  return { ends, material, shade };
}

/** Overhead rail bridges across the gorge (Foundry Canyon): open steel girders on towers. Scenery only. */
function buildBridges() {
  const steel = new THREE.MeshStandardMaterial({ color: 0x3b302b, metalness: 0.6, roughness: 0.55, flatShading: true });
  const rust = new THREE.MeshStandardMaterial({ color: 0x7a3e22, metalness: 0.3, roughness: 0.8, flatShading: true });
  for (const f of trackInfo.bridges ?? []) {
    const i = Math.round(f * N) % N, p = track.pts[i];
    const span = (Math.max(track.edgeN[i], track.edgeP[i]) + RIM_WIDTH * 0.7) * 2;
    const h = 22;
    const group = new THREE.Group();
    for (const along of [-2.2, 2.2]) {
      const girder = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.8, span), steel);
      girder.position.set(along, h, 0);
      group.add(girder);
    }
    for (let z = -span / 2 + 2; z < span / 2; z += 4) {
      const tie = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.4, 1), rust);       // sleepers under the rails
      tie.position.set(0, h + 1, z);
      group.add(tie);
    }
    for (const side of [-1, 1]) {
      const tower = new THREE.Mesh(new THREE.BoxGeometry(6, h, 4), rust);
      tower.position.set(0, h / 2, side * (span / 2 - 2));
      group.add(tower);
    }
    group.position.set(p.x, 0, p.y);
    group.rotation.y = -p.angle;
    group.traverse((o) => { o.castShadow = true; });
    add(group);
  }
}

/** A covered shortcut: timber pit-props and roof beams along it, open between so you can still see the pods. */
function buildTunnels() {
  const timber = new THREE.MeshStandardMaterial({ color: 0x5c4030, roughness: 0.9, flatShading: true });
  const soot = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false });
  for (const s of shortcuts.filter((sc) => sc.covered)) {
    buildTrackSurface(s, null, { rows: [8, s.count - 9], lift: 0.01, material: soot, layer: 2, fade: intoTheRoad(s), step: 3 });
    const hw = s.halfWidth;
    for (let i = 10; i < s.count - 10; i += 4) {
      const p = s.pts[i];
      // None where a post would stand out on the main road.
      if ([-1, 1].some((side) => onOtherRoute(p.x + p.nx * side * (hw + 0.5), p.y + p.ny * side * (hw + 0.5), s))) continue;
      const frame = new THREE.Group();
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.9, 10, 0.9), timber);
        post.position.set(0, 5, side * (hw + 0.5));
        frame.add(post);
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(1, 1, hw * 2 + 2.4), timber);
      beam.position.set(0, 10, 0);
      frame.add(beam);
      frame.position.set(p.x, 0, p.y);
      frame.rotation.y = -p.angle;
      frame.traverse((o) => { o.castShadow = true; });
      add(frame);
    }
  }
}

/**
 * Hot zones (Foundry Canyon): molten slag running in gutters at the wall foot, and slag pools glowing
 * beyond the walls, so you can see where the engines will run hot.
 */
function buildHotZones() {
  if (!trackInfo.hotZones?.length) return;
  const glow = new THREE.MeshBasicMaterial({ color: look.glow, side: THREE.DoubleSide });   // one side's strip winds the other way
  for (const side of [-1, 1]) {
    const positions = [], indices = [];
    let rowCount = 0;
    const flush = () => {
      if (rowCount >= 2) {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geo.setIndex(indices.slice());
        add(new THREE.Mesh(geo, glow));
      }
      positions.length = indices.length = 0; rowCount = 0;
    };
    for (let i = 0; i <= (track.closed ? N : N - 1); i++) {
      if (heatAt[i % N] <= 1 || rimReach(track, i % N, side) < 3) { flush(); continue; }
      const p = track.pts[i % N], hw = wallAt(track, i % N, side);
      for (const off of [hw - 1.2, hw - 0.1]) positions.push(p.x + p.nx * side * off, 0.07, p.y + p.ny * side * off);
      if (rowCount > 0) { const a = (rowCount - 1) * 2; indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      rowCount++;
    }
    flush();
  }
  // Pools out beyond the rim.
  const pool = new THREE.MeshBasicMaterial({ color: look.glow });
  const crust = new THREE.MeshStandardMaterial({ color: 0x1e1512, roughness: 1, flatShading: true });
  for (let i = 0; i < N; i += 9) {
    if (heatAt[i] <= 1) continue;
    const p = track.pts[i];
    for (const side of [-1, 1]) {
      const hw = wallAt(track, i, side), off = hw + RIM_WIDTH + worldRange(8, 22);
      const x = p.x + p.nx * side * off, z = p.y + p.ny * side * off;
      const r = worldRange(5, 12);
      if (nearestGlobal(x, z).distance < hw + RIM_WIDTH + r) continue;
      const lip = add(new THREE.Mesh(new THREE.CylinderGeometry(r + 2.5, r + 4, 1.2, 9), crust));
      lip.position.set(x, 0.4, z);
      const melt = add(new THREE.Mesh(new THREE.CircleGeometry(r, 12).rotateX(-Math.PI / 2), pool));
      melt.position.set(x, 1.05, z);
    }
  }
}

/** Cracked salt crust drawn over the stretches where pods kick up spray (Salt Flats). */
function buildCrust() {
  const zones = trackInfo.crust ?? [];
  if (!zones.length && !shortcuts.some((s) => s.crust)) return;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const g = canvas.getContext('2d');
  // Plates of crust: a jittered grid of cells, each outlined by a crack, lighter in the middle.
  const cell = 32, jitter = () => randRange(-9, 9);
  const corner = [];
  for (let gy = 0; gy <= 8; gy++) for (let gx = 0; gx <= 8; gx++) {
    const edge = gx === 0 || gx === 8 || gy === 0 || gy === 8;   // keep the edges straight so the texture tiles
    corner.push([gx * cell + (edge ? 0 : jitter()), gy * cell + (edge ? 0 : jitter())]);
  }
  const c = (gx, gy) => corner[gy * 9 + gx];
  for (let gy = 0; gy < 8; gy++) for (let gx = 0; gx < 8; gx++) {
    const quad = [c(gx, gy), c(gx + 1, gy), c(gx + 1, gy + 1), c(gx, gy + 1)];
    g.beginPath();
    quad.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.globalAlpha = 0.45;
    g.fillStyle = '#f6f4ef';
    g.fill();
    g.globalAlpha = 0.6;
    g.strokeStyle = look.surface.streak;
    g.lineWidth = 1.5;
    g.stroke();
  }
  g.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  for (const [from, to] of zones) {
    const a = Math.round(from * N), b = Math.round(to * N);
    const length = b >= a ? b - a : b + N - a;
    // It breaks up at both ends, not along a ruled line.
    const fade = (i, lat) => { const k = (i - a + N) % N; return clamp01((Math.min(k, length - k) - 4 * ragged(i, lat)) / 5); };
    buildTrackSurface(track, tex, { rows: [a, a + length], lift: 0.01, layer: 1, fade, step: 5 });
  }
  for (const s of shortcuts.filter((sc) => sc.crust)) buildTrackSurface(s, tex, { lift: 0.01, layer: 2, fade: intoTheRoad(s), step: 3 });
}

/**
 * Stadium edges: a concrete barrier with red and white kerb blocks along the top, instead of canyon
 * walls. It stops where another branch of the track crosses. Still just a wall to the physics.
 * h: how high. topped: what goes along the top of it.
 * @param {any} route @param {{ keep?: (i: number, side: number) => boolean, colours?: any, h?: number, topped?: (places: any[], h: number) => void }} [options]
 */
function buildBarriers(route, { keep = () => true, colours = look, h = 2.4, topped = kerbBlocks } = {}) {
  const thick = 1.1;
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, side: THREE.DoubleSide });
  const shade = (v, col, out) => out.setRGB(...(col === 0 || col === 3 ? colours.wallLow : col === 1 ? colours.wallHigh : colours.wallTop), THREE.SRGBColorSpace);
  const kerbs = [], ends = [];
  const n = route.count;
  const last = route.closed ? n : n - 1;
  for (const side of [-1, 1]) {
    // Where the top of the barrier is at a sample, which way it runs there, and stretch: how much further (or less far, inside
    // a bend) it is there from one sample to the next than along the middle of the road. What stands on it is as long.
    const top = (i) => {
      const j = route.closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i)), p = route.pts[j], off = side * (wallAt(route, j, side) + thick / 2);
      return { x: p.x + p.nx * off, z: p.y + p.ny * off };
    };
    const lie = (i) => {
      const a = top(i - 1), b = top(i + 1), dx = b.x - a.x, dz = b.z - a.z;
      const between = route.closed || (i > 0 && i < n - 1) ? 2 : 1;
      return { ...top(i), angle: Math.atan2(dz, dx), stretch: Math.hypot(dx, dz) / (between * SAMPLE_SPACING) };
    };
    let rows = [];
    const flush = () => {
      if (rows.length >= 2) { const mesh = add(new THREE.Mesh(stripGeometry(rows, shade), material)); mesh.castShadow = mesh.receiveShadow = true; ends.push(...endsOf(rows)); }
      rows = [];
    };
    for (let i = 0; i <= last; i++) {
      const p = route.pts[i % n];
      const hw = wallAt(route, i % n, side);
      if (!keep(i % n, side) || rimReach(route, i % n, side, 4) < 1.5) { flush(); continue; }
      const at = (offset, y) => new THREE.Vector3(p.x + p.nx * side * offset, y, p.y + p.ny * side * offset);
      rows.push([at(hw, 0), at(hw, h), at(hw + thick, h), at(hw + thick, 0)]);
      if (i < n) kerbs.push({ ...lie(i), red: i % 2 === 0 });
    }
    flush();
  }
  topped(kerbs, h);
  return { ends, material, shade };
}

/** The scale that makes a block on top of a barrier as long as its place is. */
const long = (place) => new THREE.Vector3(place.stretch, 1, 1);

/** Red and white kerb blocks along the top of a barrier h high, one a sample. */
function kerbBlocks(kerbs, h) {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(4.05, 0.5, 1.3), new THREE.MeshStandardMaterial({ roughness: 0.6 }), kerbs.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const red = new THREE.Color(0xc8321e), white = new THREE.Color(0xf4f1ea);
  kerbs.forEach((k, j) => {
    mesh.setMatrixAt(j, m.compose(new THREE.Vector3(k.x, h + 0.25, k.z), q.setFromAxisAngle(up, -k.angle), long(k)));
    mesh.setColorAt(j, k.red ? red : white);
  });
  mesh.castShadow = true;
  add(mesh);
}

/** The edge of the airfield: low concrete blocks, with an oil drum standing on them every few units, in whatever paint was left. */
const buildDrums = (route, options = {}) => buildBarriers(route, { ...options, h: 1.3, topped: oilDrums });
function oilDrums(places, h) {
  const drums = places.filter((_, k) => k % 2 === 0);
  const mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.95, 0.95, 2.6, 8), new THREE.MeshStandardMaterial({ roughness: 0.7, flatShading: true }), drums.length);
  const m = new THREE.Matrix4(), paint = [0xc8402a, 0xf0ece0, 0xc8402a, 0xf0ece0, 0x8a4a2c, 0xf0ece0].map((c) => new THREE.Color(c));
  drums.forEach((d, k) => { mesh.setMatrixAt(k, m.makeTranslation(d.x, h + 1.3, d.z)); mesh.setColorAt(k, paint[k % paint.length]); });
  mesh.castShadow = true;
  add(mesh);
}

/** The edge of a country road: a dry stone wall with a clipped hedge behind the top of it, and a lamp here and there. */
const buildHedges = (route, options = {}) => buildBarriers(route, { ...options, h: 1.6, topped: hedges });
function hedges(places, h) {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  const leaf = new THREE.MeshStandardMaterial({ color: 0x4f6a45, roughness: 1, flatShading: true });
  const lamps = places.filter((_, k) => k % 14 === 0);
  const rows = [
    [places, new THREE.BoxGeometry(4.3, 1.3, 1.5), leaf, h + 0.6],
    [lamps, new THREE.CylinderGeometry(0.16, 0.22, 7, 5), new THREE.MeshStandardMaterial({ color: 0x33302c, roughness: 0.7 }), h + 3.5],
    [lamps, new THREE.SphereGeometry(0.75, 7, 5), new THREE.MeshBasicMaterial({ color: 0xffdf9a }), h + 7.2],
  ];
  for (const [list, shape, material, y] of rows) {
    const mesh = new THREE.InstancedMesh(shape, material, list.length);
    list.forEach((d, k) => mesh.setMatrixAt(k, m.compose(new THREE.Vector3(d.x, y, d.z), q.setFromAxisAngle(up, -d.angle), list === places ? long(d) : one)));
    mesh.castShadow = shape.type === 'BoxGeometry';
    add(mesh);
  }
}

/** The edge of a farm: a low bank with bales of straw along the top. */
const buildBales = (route, options = {}) => buildBarriers(route, { ...options, h: 1.1, topped: strawBales });
function strawBales(places, h) {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(3.5, 1.7, 1.9), new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), places.length);
  const shades = [0xd9bb62, 0xcfae55, 0xe2c874].map((c) => new THREE.Color(c));
  places.forEach((d, k) => { mesh.setMatrixAt(k, m.compose(new THREE.Vector3(d.x, h + 0.85, d.z), q.setFromAxisAngle(up, -d.angle + Math.sin(k * 7.3) * 0.12), long(d))); mesh.setColorAt(k, shades[k * 5 % 3]); });
  mesh.castShadow = true;
  add(mesh);
}

/** The edge of a highway: a low kerb and a steel rail on posts, with a reflector on every fourth. */
const buildRails = (route, options = {}) => buildBarriers(route, { ...options, h: 0.7, topped: guardRail });
function guardRail(places, h) {
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  const rows = [
    [places, new THREE.BoxGeometry(4.2, 0.9, 0.35), new THREE.MeshStandardMaterial({ color: 0xc9ccca, metalness: 0.45, roughness: 0.45 }), h + 1.3],
    [places.filter((_, k) => k % 2 === 0), new THREE.BoxGeometry(0.35, 1.7, 0.6), new THREE.MeshStandardMaterial({ color: 0x6d655a, roughness: 0.8 }), h + 0.85],
    [places.filter((_, k) => k % 8 === 0), new THREE.BoxGeometry(0.6, 0.6, 0.6), new THREE.MeshBasicMaterial({ color: 0xff9a3c }), h + 2.1],
  ];
  for (const [list, shape, material, y] of rows) {
    const mesh = new THREE.InstancedMesh(shape, material, list.length);
    list.forEach((d, k) => mesh.setMatrixAt(k, m.compose(new THREE.Vector3(d.x, y, d.z), q.setFromAxisAngle(up, -d.angle), list === places ? long(d) : one)));
    add(mesh);
  }
}

/** The edge of the tank yard: concrete, with the old tank traps standing on it. */
const buildTraps = (route, options = {}) => buildBarriers(route, { ...options, h: 1.5, topped: tankTraps });
function tankTraps(places, h) {
  const traps = places.filter((_, k) => k % 3 === 0), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  const mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.45, 1.5, 2.6, 4).rotateY(Math.PI / 4), new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }), traps.length);
  const paint = [0xb9b6aa, 0xd9a52e].map((c) => new THREE.Color(c));
  traps.forEach((d, k) => { mesh.setMatrixAt(k, m.compose(new THREE.Vector3(d.x, h + 1.3, d.z), q.setFromAxisAngle(up, -d.angle), one)); mesh.setColorAt(k, paint[k % 4 ? 0 : 1]); });
  mesh.castShadow = true;
  add(mesh);
}

/** The edge of the harbour: a stone quay, with an iron bollard here and an old tyre there. */
const buildQuay = (route, options = {}) => buildBarriers(route, { ...options, h: 2, topped: bollards });
function bollards(places, h) {
  const posts = places.filter((_, k) => k % 6 === 0), tyres = places.filter((_, k) => k % 6 === 3);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  const rows = [
    [posts, new THREE.CylinderGeometry(1, 0.7, 1.8, 8), 0xd9a52e, h + 0.9],
    [tyres, new THREE.TorusGeometry(1, 0.42, 5, 10), 0x2b2a2a, h + 0.7],
  ];
  for (const [list, shape, color, y] of rows) {
    const mesh = new THREE.InstancedMesh(shape, new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true }), list.length);
    list.forEach((d, k) => mesh.setMatrixAt(k, m.compose(new THREE.Vector3(d.x, y, d.z), q.setFromAxisAngle(up, -d.angle), one)));
    mesh.castShadow = true;
    add(mesh);
  }
}

/** A canvas of crowd: rows of little heads and shirts in every colour, for the stands. */
function crowdTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 64;
  const g = canvas.getContext('2d');
  g.fillStyle = '#3a3330';
  g.fillRect(0, 0, 256, 64);
  const shirts = ['#d8572a', '#e8b02a', '#f4f1ea', '#2a6fd8', '#c8321e', '#3c8a4a', '#7a3e9a', '#1d140c'];
  for (let y = 4; y < 64; y += 8) {
    for (let x = 2; x < 256; x += 4 + Math.random() * 3) {
      if (Math.random() < 0.15) continue;                     // empty seat
      g.fillStyle = shirts[Math.floor(Math.random() * shirts.length)];
      g.fillRect(x, y, 3, 4);
      g.fillStyle = '#e2b48c';
      g.fillRect(x + 0.5, y - 2, 2, 2);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Stadium grandstands: stepped tiers of crowd under a roof, set back behind the barrier wherever
 * there is room (clear of every bit of road, the crossroads included) and facing the track.
 */
function buildStands() {
  const hw = track.halfWidth, length = 44, tiers = 4, tierDepth = 3.5, tierRise = 1.7, back = hw + 5;
  const depth = tiers * tierDepth;
  const tierBoxes = [], roofs = [], posts = [], placed = [];
  const clear = (p, side, along, out) => {
    const x = p.x + p.tx * along + p.nx * side * out, z = p.y + p.ty * along + p.ny * side * out;
    return nearestGlobal(x, z).distance > hw + 3;
  };
  for (let i = 8; i < N; i += 16) {
    const p = track.pts[i];
    for (const side of [-1, 1]) {
      const cx = p.x + p.nx * side * (back + depth / 2), cz = p.y + p.ny * side * (back + depth / 2);
      if (placed.some(([x, z]) => Math.hypot(x - cx, z - cz) < length)) continue;
      const corners = [[-length / 2, back], [length / 2, back], [-length / 2, back + depth], [length / 2, back + depth], [0, back]];
      if (!corners.every(([along, out]) => clear(p, side, along, out))) continue;
      placed.push([cx, cz]);
      // Stand space: x along the track, z away from it (side picks which way), y up.
      const frame = (along, out, y) => new THREE.Vector3(p.x + p.tx * along + p.nx * side * out, y, p.y + p.ty * along + p.ny * side * out);
      const angle = -p.angle;
      for (let k = 0; k < tiers; k++) {
        const height = tierRise * (k + 1);
        tierBoxes.push({ at: frame(0, back + tierDepth * (k + 0.5), height / 2), angle, scale: new THREE.Vector3(length, height, tierDepth) });
      }
      const roofY = tierRise * tiers + 6;
      // The roof only shades the back rows, so the crowd still shows from the camera above.
      roofs.push({ at: frame(0, back + depth * 0.8 + 1, roofY), angle, scale: new THREE.Vector3(length + 2, 0.6, depth * 0.4 + 2) });
      for (const along of [-length / 2 + 1, length / 2 - 1]) posts.push({ at: frame(along, back + depth + 0.5, roofY / 2), angle, scale: new THREE.Vector3(0.8, roofY, 0.8) });
    }
  }
  const box = new THREE.BoxGeometry(1, 1, 1);
  const instanced = (list, material) => {
    if (!list.length) return;
    const mesh = new THREE.InstancedMesh(box, material, list.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    list.forEach((b, j) => mesh.setMatrixAt(j, m.compose(b.at, q.setFromAxisAngle(up, b.angle), b.scale)));
    mesh.castShadow = mesh.receiveShadow = true;
    add(mesh);
  };
  instanced(tierBoxes, new THREE.MeshStandardMaterial({ map: crowdTexture(), roughness: 0.9 }));
  instanced(roofs, new THREE.MeshStandardMaterial({ color: 0xd8572a, roughness: 0.7, side: THREE.DoubleSide }));
  instanced(posts, new THREE.MeshStandardMaterial({ color: 0x4a3a30, metalness: 0.5, roughness: 0.6 }));
}

/** Floodlight towers round the stadium, just behind the barrier. */
function buildFloodlights() {
  const hw = track.halfWidth;
  const pole = new THREE.MeshStandardMaterial({ color: 0x4a3a30, metalness: 0.5, roughness: 0.6, flatShading: true });
  const lamp = new THREE.MeshStandardMaterial({ color: 0xfff2d0, emissive: 0xfff2d0, emissiveIntensity: 0.9 });
  const h = 34;
  for (let i = 20, k = 0; i < N; i += 50, k++) {
    const p = track.pts[i];
    const side = k % 2 ? 1 : -1;
    const x = p.x + p.nx * side * (hw + 3.5), z = p.y + p.ny * side * (hw + 3.5);
    if (nearestGlobal(x, z).distance < hw + 2) continue;
    const group = new THREE.Group();
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, h, 6), pole);
    mast.position.y = h / 2;
    const head = new THREE.Mesh(new THREE.BoxGeometry(1, 2.2, 4.5), lamp);
    head.position.set(0, h + 1.5, 0);
    group.add(mast, head);
    group.position.set(x, 0, z);
    group.rotation.y = -p.angle;
    group.traverse((o) => { o.castShadow = true; });
    add(group);
  }
}

/**
 * Crossroads: a box junction painted where the branches cross, yellow cross-hatching on the road, so
 * you can see at speed where the traffic comes across. Laid over both branches' surfaces.
 */
function buildJunctions() {
  if (!crossings.length) return;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const g = canvas.getContext('2d');
  g.fillStyle = look.surface.base;
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = '#e8b02a';
  g.lineWidth = 5;
  for (let k = -256; k <= 512; k += 40) {
    g.beginPath(); g.moveTo(k, 0); g.lineTo(k + 256, 256); g.stroke();
    g.beginPath(); g.moveTo(k, 256); g.lineTo(k + 256, 0); g.stroke();
  }
  g.lineWidth = 10;
  g.strokeRect(5, 5, 246, 246);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const material = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, side: THREE.DoubleSide, ...PAINTED });
  for (const c of crossings) {
    const a = track.pts[c.a], b = track.pts[c.b];
    const reach = track.halfWidth / c.sin;
    const corner = (u, v) => [c.x + (a.tx * u + b.tx * v) * reach, 0.06, c.y + (a.ty * u + b.ty * v) * reach];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([...corner(-1, -1), ...corner(1, -1), ...corner(-1, 1), ...corner(1, 1)], 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
    // Facing up whichever way the two roads cross, or the sun lights its underside and it comes out black.
    geo.setIndex(a.tx * b.ty - a.ty * b.tx > 0 ? [0, 2, 1, 1, 2, 3] : [0, 1, 2, 1, 3, 2]);
    const mesh = add(new THREE.Mesh(geo, material));
    mesh.receiveShadow = true;
  }
}


/**
 * The hulk of an old pod lying where it crashed (an open course's wrecks): two burnt-out engines, one on
 * its side, a crumpled cockpit and a scorch mark. About as tall as the sim's wreck height, so it looks
 * like something a pod in the air would clear.
 */
const wreckMaterials = () => ({
  hull: new THREE.MeshStandardMaterial({ color: 0x4a4038, metalness: 0.4, roughness: 0.75, flatShading: true }),
  rust: new THREE.MeshStandardMaterial({ color: 0x7a3e22, metalness: 0.2, roughness: 0.9, flatShading: true }),
  soot: new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }),
});
let wreckMat = null;
function buildWreck(o) {
  wreckMat ??= wreckMaterials();
  const { hull, rust, soot } = wreckMat;
  const r = o.radius;
  const group = new THREE.Group();
  const engine = (x, z, roll, mat) => {
    const e = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.32, r * 0.38, r * 1.5, 8), mat);
    e.rotation.z = Math.PI / 2;
    e.rotation.x = roll;
    e.position.set(x, r * 0.33, z);
    group.add(e);
  };
  engine(r * 0.1, -r * 0.45, 0.3, hull);
  engine(-r * 0.25, r * 0.55, 1.2, rust);
  const cockpit = new THREE.Mesh(new THREE.DodecahedronGeometry(r * 0.38, 0), hull);
  cockpit.scale.set(1.6, 0.6, 0.9);
  cockpit.position.set(-r * 0.95, r * 0.22, r * 0.05);
  group.add(cockpit);
  const strut = new THREE.Mesh(new THREE.BoxGeometry(r * 1.2, 0.25, 0.25), rust);
  strut.position.set(-r * 0.5, r * 0.3, 0.1);
  strut.rotation.y = 0.5;
  group.add(strut);
  group.traverse((m) => { m.castShadow = m.receiveShadow = true; });
  const scorch = new THREE.Mesh(new THREE.CircleGeometry(r * 1.4, 14).rotateX(-Math.PI / 2), soot);
  scorch.position.y = 0.05;
  scorch.castShadow = false;
  group.add(scorch);
  group.position.set(o.x, 0, o.y);
  group.rotation.y = o.heading ?? 0;
  add(group);
}

/**
 * Open course ground: the open ground between the walls is rough (stones, scrub, darker sand), and the
 * marked course is laid over it in the track's own surface. Scattered stones and dry scrub dress the rough.
 */
/** Samples per piece of an open course's ground and scenery, so pieces out of view are skipped. */
const CHUNK = 40;

function buildOpenGround(surfaceTexture) {
  const roughLook = look.rough ?? look.ground;
  const roughTex = makeSpeckleTexture({ ...roughLook, streaks: 0, repeat: 1 });
  // In chunks along the lap, so the camera skips the parts out of view or past the fog.
  for (let a = 0; a < N; a += CHUNK) buildTrackSurface(track, roughTex, { uScale: 1 / 24, rows: [a, Math.min(N, a + CHUNK)] });
  for (let a = 0; a < N; a += CHUNK) buildTrackSurface(track, surfaceTexture, { lift: 0.04, layer: 2, edges: (i) => [courseLo[i], courseHi[i]], rows: [a, Math.min(N, a + CHUNK)] });
  buildCourseEdges();
  // Stones and scrub out on the rough, never on the marked course.
  const stones = [], scrub = [];
  for (let i = 0; i < N; i += 3) {
    const p = track.pts[i];
    for (const side of [-1, 1]) {
      const edge = side > 0 ? courseHi[i] : courseLo[i];
      const wall = wallAt(track, i, side) * side;
      const room = Math.abs(wall - edge);
      if (room < 8) continue;
      for (let k = 0; k < Math.ceil(room / 20); k++) {
        const lat = edge + side * worldRange(3, room - 2);
        const at = { x: p.x + p.nx * lat + p.tx * worldRange(-4, 4), z: p.y + p.ny * lat + p.ty * worldRange(-4, 4) };
        if (worldRandom() < 0.6) stones.push({ ...at, i, s: worldRange(0.4, 1.4), r: worldRange(0, Math.PI) });
        else scrub.push({ ...at, i, s: worldRange(0.8, 1.8), r: worldRange(0, Math.PI) });
      }
    }
  }
  // Thousands of them: in chunks along the lap (culled out of view and past the fog), casting no shadows.
  const scatter = (list, geo, material, height) => {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    for (const part of chunked(list)) {
      const mesh = new THREE.InstancedMesh(geo, material, part.length);
      part.forEach((o, k) => mesh.setMatrixAt(k, m.compose(new THREE.Vector3(o.x, height * o.s, o.z), q.setFromAxisAngle(up, o.r), new THREE.Vector3(o.s, o.s * 0.7, o.s))));
      mesh.computeBoundingSphere();
      mesh.receiveShadow = true;
      add(mesh);
    }
  };
  const chunked = (list) => {
    const parts = new Map();
    for (const o of list) { const c = Math.floor(o.i / CHUNK); parts.set(c, [...(parts.get(c) ?? []), o]); }
    return [...parts.values()];
  };
  scatter(stones, new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: look.rock, flatShading: true, roughness: 0.95 }), 0.3);
  scatter(scrub, new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0x8a7a4a, flatShading: true, roughness: 1 }), 0.5);
}

/**
 * Painted kerbs along both edges of the marked course, red and white in 8 unit blocks, along the pit
 * straight only (the raceway part of an open course). Left out where a wall is the edge.
 */
function buildCourseEdges() {
  const KERB = 1.8;
  const positions = [], colors = [], indices = [];
  const red = new THREE.Color(0xc8402c), white = new THREE.Color(0xf2eee6);
  for (const side of [-1, 1]) {
    let open = false;
    for (let k = 0; k <= N; k++) {
      const i = k % N, p = track.pts[i];
      const edge = side > 0 ? courseHi[i] : courseLo[i];
      // Raceway trim only along the pit straight; out on the rest of the lap it's plain desert.
      const byPits = !!pitLane && indexDelta(pitLane.entry - 12, i) >= 0 && indexDelta(i, pitLane.exit + 12) >= 0;
      const show = byPits && Math.abs(wallAt(track, i, side) * side - edge) >= 4;
      if (!show) { open = false; continue; }
      const inner = edge - side * KERB;
      const c = Math.floor(k / 2) % 2 ? red : white;
      // Each sample starts a new pair of vertices; colour blocks change every 2 samples, so duplicate
      // the pair where the colour changes to keep the blocks sharp.
      const pushPair = (col) => {
        positions.push(p.x + p.nx * inner, 0.06, p.y + p.ny * inner, p.x + p.nx * edge, 0.06, p.y + p.ny * edge);
        colors.push(col.r, col.g, col.b, col.r, col.g, col.b);
      };
      if (open) {
        const prev = Math.floor((k - 1) / 2) % 2 ? red : white;
        pushPair(prev);
        const a = positions.length / 3 - 4;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
      pushPair(c);
      open = true;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -12 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  add(mesh);
}

/**
 * Checkpoint gates: a tall beacon tower either side of the opening, with a yellow and black banner across
 * high overhead, so you can see the next one coming from a long way off.
 */
function buildCheckpointGates() {
  const metal = new THREE.MeshStandardMaterial({ color: 0x3b302b, metalness: 0.5, roughness: 0.6, flatShading: true });
  const lamp = new THREE.MeshStandardMaterial({ color: 0xffb020, emissive: 0xffa010, emissiveIntensity: 1.1 });
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 16;
  const g = canvas.getContext('2d');
  for (let x = 0; x < 256; x += 16) { g.fillStyle = (x / 16) % 2 ? '#1d140c' : '#e8b02a'; g.fillRect(x, 0, 16, 16); }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  const banner = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 });
  const h = 13;
  for (const gate of gates) {
    const p = track.pts[gate.index];
    const mid = (gate.lo + gate.hi) / 2, half = (gate.hi - gate.lo) / 2;
    const group = new THREE.Group();
    for (const side of [-1, 1]) {
      const tower = new THREE.Mesh(new THREE.BoxGeometry(1.2, h, 1.2), metal);
      tower.position.set(0, h / 2, side * half);
      const head = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.8, 1.8), lamp);
      head.position.set(0, h + 0.9, side * half);
      group.add(tower, head);
    }
    const tape = banner.clone();
    tape.map = tex.clone();
    tape.map.repeat.set(half / 4, 1);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.6, half * 2), tape);
    beam.position.set(0, h - 1.2, 0);
    group.add(beam);
    group.traverse((o) => { o.castShadow = true; });
    group.position.set(p.x + p.nx * mid, 0, p.y + p.ny * mid);
    group.rotation.y = -p.angle;
    add(group);
  }
}

/**
 * The pit lane: a row of garages along its outer side, the boxes painted on the lane, and white lines
 * across it where the speed limit starts and ends.
 */
function buildPits() {
  if (!pitLane) return;
  // Which side of the lane is away from the track.
  const mid = pitLane.pts[Math.round(pitLane.count / 2)];
  const m0 = track.pts.reduce((best, p) => (Math.hypot(p.x - mid.x, p.y - mid.y) < Math.hypot(best.x - mid.x, best.y - mid.y) ? p : best), track.pts[0]);
  const out = ((mid.x - m0.x) * mid.nx + (mid.y - m0.y) * mid.ny) > 0 ? 1 : -1;
  const hw = pitLane.halfWidth;
  // Box markings: yellow outlines on the lane, one per crew.
  const paint = new THREE.MeshStandardMaterial({ color: 0xe8b02a, roughness: 0.8 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf6f2ea, roughness: 0.8 });
  for (let i = pitBox[0]; i <= pitBox[1]; i += 6) {
    const p = pitLane.pts[i];
    const box = new THREE.Mesh(new THREE.PlaneGeometry(14, 0.5).rotateX(-Math.PI / 2), paint);
    box.position.set(p.x + p.nx * out * 2, 0.06, p.y + p.ny * out * 2);
    box.rotation.y = -p.angle + Math.PI / 2;
    add(box);
  }
  for (const i of pitLimiter) {
    const p = pitLane.pts[i];
    const line = new THREE.Mesh(new THREE.PlaneGeometry(1.2, hw * 2).rotateX(-Math.PI / 2), white);
    line.position.set(p.x, 0.06, p.y);
    line.rotation.y = -p.angle;
    add(line);
  }
  // Garages: a long low building with open bays and a striped awning, behind the lane's outer wall.
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xb8a48a, roughness: 0.9, flatShading: true });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xd8572a, roughness: 0.7, side: THREE.DoubleSide });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x2a2018, roughness: 1 });
  for (let i = pitBox[0] - 6; i <= pitBox[1] + 6; i += 4) {
    const p = pitLane.pts[Math.max(0, Math.min(pitLane.count - 1, i))];
    const back = hw + 8;
    const bay = new THREE.Group();
    const block = new THREE.Mesh(new THREE.BoxGeometry(3.9, 7, 12), wallMat);
    block.position.set(0, 3.5, 0);
    const door = new THREE.Mesh(new THREE.BoxGeometry(3, 5, 0.3), darkMat);
    door.position.set(0, 2.5, -6.1);
    const awning = new THREE.Mesh(new THREE.BoxGeometry(4, 0.3, 4), roofMat);
    awning.position.set(0, 6, -7.8);
    bay.add(block, door, awning);
    bay.traverse((o) => { o.castShadow = o.receiveShadow = true; });
    bay.position.set(p.x + p.nx * out * back, 0, p.y + p.ny * out * back);
    bay.rotation.y = -p.angle + (out > 0 ? 0 : Math.PI);
    add(bay);
  }
}

/** Natural rock arches over the course (tracks.js arches, lap fractions), wall top to wall top. Scenery only. */
/**
 * Faults: a crack straight across the ground, wall to wall and a little into the walls: a broken
 * lighter lip, then black depth. The organisers' ramps (buildRamps) sit on its near edge.
 */
function buildFaults() {
  if (!faults.length) return;
  const positions = [], colors = [], indices = [];
  const lip = new THREE.Color(0x5a3a24), deep = new THREE.Color(0x0d0805);
  for (const f of faults) {
    const route = routes[f.route], p = route.pts[f.index];
    const lo = -wallAt(route, f.index, -1) - 8, hi = wallAt(route, f.index, 1) + 8;
    const steps = Math.ceil((hi - lo) / 3);
    // Across the crack (along the road) from the near edge to the far: lip, depth, depth, lip.
    const bands = [[0, lip], [1.6, deep], [f.span - 1.6, deep], [f.span, lip]];
    const base = positions.length / 3;
    for (let c = 0; c <= steps; c++) {
      const lat = lo + (hi - lo) * c / steps;
      const jag = () => worldRange(-1.2, 1.2);
      const near = jag(), far = jag();
      for (const [along, col] of bands) {
        const a = along + (along < f.span / 2 ? near : far) * (along === 0 || along === f.span ? 1 : 0.6);
        positions.push(p.x + p.tx * a + p.nx * lat, 0.09, p.y + p.ty * a + p.ny * lat);
        colors.push(col.r, col.g, col.b);
      }
      if (c < steps) {
        for (let b = 0; b < bands.length - 1; b++) {
          const v = base + c * bands.length + b, w = v + bands.length;
          indices.push(v, w, v + 1, v + 1, w, w + 1);
        }
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -20 }));
  mesh.receiveShadow = true;
  add(mesh);
}

function buildArches() {
  const material = new THREE.MeshStandardMaterial({ color: look.sceneryColor, flatShading: true, roughness: 0.95 });
  for (const f of trackInfo.arches ?? []) {
    const i = Math.round(f * N) % N;
    const p = track.pts[i];
    const lo = -wallAt(track, i, -1), hi = wallAt(track, i, 1);
    const span = hi - lo + 10, mid = (hi + lo) / 2;
    const arch = new THREE.Mesh(new THREE.TorusGeometry(span / 2, 3, 5, 12, Math.PI), material);
    arch.scale.set(1, 1.1, 1.4);
    arch.position.set(p.x + p.nx * mid, 0, p.y + p.ny * mid);
    arch.rotation.y = -p.angle + Math.PI / 2;
    arch.castShadow = arch.receiveShadow = true;
    add(arch);
  }
}

/** Concrete for the pit lane walls. */
const PIT_CONCRETE = { wallLow: [0.55, 0.53, 0.50], wallHigh: [0.72, 0.70, 0.66], wallTop: [0.82, 0.80, 0.76] };

/** Frees the GPU memory of everything in the world group and empties it. */
function clearWorld() {
  world.traverse((/** @type {any} */ o) => {
    o.geometry?.dispose();
    for (const m of [o.material].flat()) { if (!m) continue; m.map?.dispose(); m.dispose(); }
  });
  world.clear();
}

const ray = new THREE.Raycaster(), DOWN = new THREE.Vector3(0, -1, 0), from = new THREE.Vector3();
/** How high the top of the scenery is at a point, or null in the lake. Slow: it looks through everything there is. */
export function heightAt(x, z) {
  ray.set(from.set(x, 400, z), DOWN);
  const hits = ray.intersectObjects(world.children);
  return hits.some((hit) => hit.object.userData.lake) ? null : hits[0]?.point.y ?? 0;
}

let builtFor = null;

/** Builds the world for the loaded track if it isn't built yet. Returns true when it (re)built. */
export function ensureWorld() {
  if (builtFor === trackInfo) return false;
  builtFor = trackInfo;
  look = trackInfo.look;
  worldRandom = seededRandom(1977);
  clearWorld();
  sky.set(look.sky);
  scene.fog.color.set(look.sky);
  Object.assign(clearAir, { near: look.fogNear, far: look.fogFar });
  // On an open course nothing past the fog is drawn at all (it would be fog-coloured anyway).
  clearAir.end = openCourse ? look.fogFar + 60 : 3000;
  setReach();
  hemi.color.set(look.hemiSky);
  hemi.groundColor.set(look.hemiGround);
  hemi.intensity = look.hemiIntensity;
  sun.color.set(look.sunColor);
  sun.intensity = look.sunIntensity;

  buildGround();
  const surfaceTexture = trackTexture();
  wreckMat = null;
  for (const route of routes) {
    if (route === track && openCourse) buildOpenGround(surfaceTexture);
    else if (route.count > LONG_ROUTE) {
      const last = route.closed ? route.count : route.count - 1;
      for (let a = 0; a < last; a += LONG_CHUNK) buildTrackSurface(route, surfaceTexture, { rows: [a, Math.min(last, a + LONG_CHUNK)] });
    } else if (route !== track && !openCourse) buildTrackSurface(route, surfaceTexture, { layer: 1, fade: intoTheRoad(route), step: 3 });
    else buildTrackSurface(route, surfaceTexture, { layer: openCourse ? 1 : 0 });
  }
  buildCrust();
  buildJunctions();
  const walls = { berm: buildBerms, stadium: buildBarriers, drums: buildDrums, quay: buildQuay, traps: buildTraps, hedge: buildHedges, bales: buildBales, rails: buildRails, kerbs: buildBarriers }[look.walls] ?? buildCanyonWalls;
  // The pit lane is walled with low concrete, and so is the main track where it runs beside the pit lane,
  // so the pits can be seen from the track. Everything else gets the track's own walls.
  const byPits = (i, side) => {
    const p = track.pts[i], off = wallAt(track, i, side) + 6;
    return !!pitLane && insideRoute(pitLane, nearestOnRoute(pitLane, p.x + p.nx * side * off, p.y + p.ny * side * off, 0, pitLane.count), -4);
  };
  const built = [];
  for (const route of routes) {
    if (route.pit) built.push(buildBarriers(route, { colours: PIT_CONCRETE }));
    else if (route === track && pitLane) { built.push(walls(route, { keep: (i, side) => !byPits(i, side) })); built.push(buildBarriers(route, { keep: byPits, colours: PIT_CONCRETE })); }
    else built.push(walls(route));
  }
  joinWalls(built);
  if (look.walls === 'stadium') { buildStands(); buildFloodlights(); }
  buildRamps();
  buildScenery();
  buildLake();
  buildObstacles();
  buildGates();
  buildBridges();
  buildTunnels();
  buildHotZones();
  if (openCourse) { buildCheckpointGates(); buildArches(); }
  if (trackInfo.marked) buildTrackMarks({ add });
  if (trackInfo.landmarks) buildLandmarks({ add, list: trackInfo.landmarks });
  if (trackInfo.runways) buildRunways({ add, list: trackInfo.runways });
  buildFaults();
  buildPits();
  buildHazards({ look, add, range: worldRange,
    surface: (tex, options) => buildTrackSurface(track, tex, options),
    texture: () => makeSpeckleTexture({ ...(look.rough ?? look.ground), repeat: 1 }) });
  sceneryShadows();
  return true;
}
ensureWorld();
