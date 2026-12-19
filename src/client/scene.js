/**
 * Renderer, camera, lights and the static world: ground, track surface, walls, scenery, rocks,
 * ramps and the start gantry. The world is built for the loaded track (track.js), dressed with that
 * track's look (tracks.js), and rebuilt whenever another track is loaded (ensureWorld).
 */
import * as THREE from 'three';
import { WALL_PLATEAU } from '../shared/config.js';
import { track, trackInfo, routes, shortcuts, nearestGlobal, onOtherRoute, obstacles, ramps, heatAt, N, RAMP_LENGTH, RAMP_RISE } from '../shared/track.js';
import { lerp, randRange, seededRandom } from '../shared/utils.js';

export const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.domElement.id = 'view';
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.body.prepend(renderer.domElement);

export const scene = new THREE.Scene();
scene.background = new THREE.Color();
scene.fog = new THREE.Fog(0xffffff, 260, 950);

export const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 1, 3000);

const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1.0);
scene.add(hemi);
export const sun = new THREE.DirectionalLight(0xffffff, 2.4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -130, right: 130, top: 130, bottom: -130, near: 10, far: 450 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.6;
scene.add(sun, sun.target);

let worldRandom = seededRandom(1977);
const worldRange = (a, b) => a + (b - a) * worldRandom();

/** Everything built for the current track. Emptied and rebuilt when the track changes. */
const world = new THREE.Group();
scene.add(world);
/** The loaded track's look (colours and set dressing, see tracks.js). */
let look = null;
const add = (obj) => { world.add(obj); return obj; };

/** Procedural speckled texture, drawn on a canvas. Gives the eye something to judge speed by. */
function makeSpeckleTexture({ size = 256, base, speckles, streaks = 0, streak = '#5a3a22', edgeBands = false, band = '#5b3b22', repeat = 1 }) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  g.fillStyle = base;
  g.fillRect(0, 0, size, size);
  for (const [color, count, maxR] of speckles) {
    g.fillStyle = color;
    for (let i = 0; i < count; i++) {
      g.globalAlpha = 0.12 + Math.random() * 0.35;
      g.beginPath();
      g.arc(Math.random() * size, Math.random() * size, 0.5 + Math.random() * maxR, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.strokeStyle = streak;
  for (let i = 0; i < streaks; i++) {          // long marks along the racing direction
    g.globalAlpha = 0.05 + Math.random() * 0.12;
    g.lineWidth = 1 + Math.random() * 3;
    const x = Math.random() * size;
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x + randRange(-4, 4), size); g.stroke();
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

function buildGround() {
  const tex = makeSpeckleTexture({ ...look.ground, repeat: 300 });
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 1 }));
  mesh.position.y = -0.02;
  mesh.receiveShadow = true;
  add(mesh);
}

const trackTexture = () => makeSpeckleTexture({ ...look.surface, streaks: 40, edgeBands: true });

/**
 * The driving surface of one route. A closed route gets one extra row to close the loop with continuous UVs.
 * rows: optional [from, to] sample range, to lay a patch (salt crust) over part of a route.
 */
function buildTrackSurface(route, tex, { rows: range = null, lift = 0, transparent = false, material = null } = {}) {
  const hw = route.halfWidth;
  const n = route.count;
  const [from, to] = range ?? [0, route.closed ? n : n - 1];
  const rows = to - from + 1;
  const positions = [], normals = [], uvs = [], indices = [];
  const y = (route.closed ? 0.03 : 0.035) + lift;   // shortcuts sit a hair above, so their mouths don't flicker
  for (let r = 0; r < rows; r++) {
    const i = from + r;
    const p = route.pts[i % n];
    const v = (p.dist + (i >= n ? route.length : 0)) / 16;
    positions.push(p.x - p.nx * hw, y, p.y - p.ny * hw, p.x + p.nx * hw, y, p.y + p.ny * hw);
    normals.push(0, 1, 0, 0, 1, 0);
    uvs.push(0, v, 1, v);
    if (r < rows - 1) {
      const a = r * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  const mesh = new THREE.Mesh(geo, material ?? new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, side: THREE.DoubleSide, transparent, depthWrite: !transparent }));
  mesh.receiveShadow = true;
  add(mesh);
}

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

/** Wall height varies smoothly along a route. Whole-number frequencies keep the main track seamless at the start line. */
function wallHeight(route, i, side) {
  const u = (i / route.count) * Math.PI * 2;
  return (10 + 5 * Math.sin(u * 7 + side * 1.7) + 3 * Math.sin(u * 23 + side)) * (look.wallScale ?? 1);
}

/** Full width of the canyon rim, from the wall foot back down to the desert floor. */
const RIM_WIDTH = 9 + WALL_PLATEAU;

/**
 * How far out from a wall foot the rock can go before it reaches another route's driving surface.
 * Where a shortcut runs beside the main track, the rock between them narrows to a ridge; where it
 * opens out of the main track there is no rock at all.
 */
function rimReach(route, p, side, width = RIM_WIDTH) {
  for (let d = 0; d <= width; d += 1.5) {
    const off = route.halfWidth + d;
    if (onOtherRoute(p.x + p.nx * side * off, p.y + p.ny * side * off, route, 0.5)) return d;
  }
  return width;
}

/** Wall colour by height: banded rock, lighter on top of the rim (column 3). */
function strata(v, col, out) {
  const band = 0.5 + 0.5 * Math.sin(v.y * 1.25 + Math.sin(v.x * 0.02) * 1.5);
  const [lr, lg, lb] = look.wallLow, [hr, hg, hb] = look.wallHigh;
  if (col === 3) out.setRGB(...look.wallTop, THREE.SRGBColorSpace);
  else out.setRGB(lerp(lr, hr, band), lerp(lg, hg, band), lerp(lb, hb, band), THREE.SRGBColorSpace);
}

function buildCanyonWalls(route) {
  const hw = route.halfWidth;
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, side: THREE.DoubleSide });
  const n = route.count;
  const last = route.closed ? n : n - 1;
  for (const side of [-1, 1]) {
    // The wall runs in stretches: it stops wherever another route opens out of this one.
    let rows = [];
    const flush = () => {
      if (rows.length >= 2) {
        const mesh = new THREE.Mesh(stripGeometry(rows, strata), material);
        mesh.castShadow = mesh.receiveShadow = true;
        add(mesh);
      }
      rows = [];
    };
    for (let i = 0; i <= last; i++) {
      const p = route.pts[i % n];
      const reach = rimReach(route, p, side);
      if (reach < 3) { flush(); continue; }
      const h = wallHeight(route, i % n, side) * Math.min(1, 0.4 + reach / RIM_WIDTH);
      const rim = h + 2 * Math.sin((i / n) * Math.PI * 2 * 41);
      const at = (offset, y) => new THREE.Vector3(p.x + p.nx * side * offset, y, p.y + p.ny * side * offset);
      rows.push([
        at(hw, 0),                                        // wall foot at the track edge
        at(hw + Math.min(1.5, reach * 0.2), h * 0.55),    // slight lean back
        at(hw + Math.min(3, reach * 0.35), h),            // top of the wall face
        at(hw + reach - Math.min(6, reach * 0.3), rim),   // far side of the rim
        at(hw + reach, 0),                                // back down to the desert floor
      ]);
    }
    flush();
  }
}

/**
 * Scenery away from the track. mesas: flat-topped buttes. spoil: dark slag heaps and old chimney stacks.
 * mountains: a far ring of hazy peaks round an open lake bed.
 */
function buildScenery() {
  const material = new THREE.MeshStandardMaterial({ color: look.sceneryColor, flatShading: true, roughness: 0.95 });
  if (look.scenery === 'mountains') {
    for (let k = 0; k < 46; k++) {
      const a = (k / 46) * Math.PI * 2 + worldRange(-0.04, 0.04);
      const d = worldRange(1250, 1550);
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
  const reach = trackInfo.halfWidth + RIM_WIDTH + 11;
  for (let tries = 0; tries < 3000 && placed < 80; tries++) {
    const x = worldRange(-950, 950), z = worldRange(-850, 950);
    const radius = worldRange(12, 50);
    if (nearestGlobal(x, z).distance < reach + radius) continue;
    if (spoil && stacks < 9 && worldRandom() < 0.2) {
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

function buildObstacles() {
  const material = new THREE.MeshStandardMaterial({ color: look.rock, flatShading: true, roughness: 0.9 });
  for (const o of obstacles) {
    const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(o.radius, 0), material);
    // Pillars stand tall; ramp rubble is low and squat, about as high as a pod can clear in a jump.
    const low = o.height < o.radius * 2;
    mesh.scale.set(1, low ? 0.55 : 1.8, 1);
    mesh.position.set(o.x, low ? o.radius * 0.3 : o.radius * 1.3, o.y);
    mesh.rotation.y = worldRange(0, Math.PI);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
  }
}

function buildStartGate() {
  const p = track.pts[0];
  const hw = track.halfWidth;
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
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
  line.position.set(p.x, 0.06, p.y);
  line.rotation.y = -p.angle;
  line.receiveShadow = true;
  add(line);
  // Gantry
  const metal = new THREE.MeshStandardMaterial({ color: 0x4a3a30, metalness: 0.5, roughness: 0.6, flatShading: true });
  const banner = new THREE.MeshStandardMaterial({ color: 0xd8572a, roughness: 0.7 });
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
  const length = RAMP_LENGTH, rise = RAMP_RISE;
  for (const r of ramps) {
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

/**
 * Salt flats edges: a low bank of scraped-up salt instead of canyon walls, with red and white marker
 * posts along it so you can read the edge at speed. Still a wall to the physics.
 */
function buildBerms(route) {
  const hw = route.halfWidth;
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, side: THREE.DoubleSide });
  const shade = (v, col, out) => out.setRGB(...(col === 1 ? look.wallTop : col === 0 ? look.wallLow : look.wallHigh), THREE.SRGBColorSpace);
  const posts = [];
  const n = route.count;
  const last = route.closed ? n : n - 1;
  for (const side of [-1, 1]) {
    let rows = [];
    const flush = () => {
      if (rows.length >= 2) { const mesh = add(new THREE.Mesh(stripGeometry(rows, shade), material)); mesh.receiveShadow = true; }
      rows = [];
    };
    for (let i = 0; i <= last; i++) {
      const p = route.pts[i % n];
      const reach = rimReach(route, p, side, 7);
      if (reach < 3) { flush(); continue; }
      const at = (offset, y) => new THREE.Vector3(p.x + p.nx * side * offset, y, p.y + p.ny * side * offset);
      rows.push([at(hw, 0), at(hw + 1.6, 2.6), at(hw + Math.min(7, reach), 0)]);
      if (i % 5 === 0 && i < n) posts.push({ x: p.x + p.nx * side * (hw + 1.6), z: p.y + p.ny * side * (hw + 1.6), red: (i / 5) % 2 === 0 });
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
}

/** Overhead rail bridges across the gorge (Foundry Canyon): open steel girders on towers. Scenery only. */
function buildBridges() {
  const steel = new THREE.MeshStandardMaterial({ color: 0x3b302b, metalness: 0.6, roughness: 0.55, flatShading: true });
  const rust = new THREE.MeshStandardMaterial({ color: 0x7a3e22, metalness: 0.3, roughness: 0.8, flatShading: true });
  for (const f of trackInfo.bridges ?? []) {
    const p = track.pts[Math.round(f * N) % N];
    const span = (track.halfWidth + RIM_WIDTH * 0.7) * 2;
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
    buildTrackSurface(s, null, { rows: [8, s.count - 9], lift: 0.01, material: soot });
    const hw = s.halfWidth;
    for (let i = 10; i < s.count - 10; i += 4) {
      const p = s.pts[i];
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
  const glow = new THREE.MeshBasicMaterial({ color: look.glow });
  const hw = track.halfWidth;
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
    for (let i = 0; i <= N; i++) {
      if (heatAt[i % N] <= 1 || rimReach(track, track.pts[i % N], side) < 3) { flush(); continue; }
      const p = track.pts[i % N];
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
      const off = hw + RIM_WIDTH + worldRange(8, 22);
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
    buildTrackSurface(track, tex, { rows: [a, b >= a ? b : b + N], lift: 0.01, transparent: true });
  }
  for (const s of shortcuts.filter((sc) => sc.crust)) buildTrackSurface(s, tex, { lift: 0.01, transparent: true });
}

/** Frees the GPU memory of everything in the world group and empties it. */
function clearWorld() {
  world.traverse((o) => {
    o.geometry?.dispose();
    for (const m of [o.material].flat()) { if (!m) continue; m.map?.dispose(); m.dispose(); }
  });
  world.clear();
}

let builtFor = null;

/** Builds the world for the loaded track if it isn't built yet. Returns true when it (re)built. */
export function ensureWorld() {
  if (builtFor === trackInfo) return false;
  builtFor = trackInfo;
  look = trackInfo.look;
  worldRandom = seededRandom(1977);
  clearWorld();
  scene.background.set(look.sky);
  scene.fog.color.set(look.sky);
  scene.fog.near = look.fogNear;
  scene.fog.far = look.fogFar;
  hemi.color.set(look.hemiSky);
  hemi.groundColor.set(look.hemiGround);
  hemi.intensity = look.hemiIntensity;
  sun.color.set(look.sunColor);
  sun.intensity = look.sunIntensity;

  buildGround();
  const surfaceTexture = trackTexture();
  for (const route of routes) buildTrackSurface(route, surfaceTexture);
  buildCrust();
  for (const route of routes) (look.walls === 'berm' ? buildBerms : buildCanyonWalls)(route);
  buildRamps();
  buildScenery();
  buildObstacles();
  buildStartGate();
  buildBridges();
  buildTunnels();
  buildHotZones();
  return true;
}
ensureWorld();
