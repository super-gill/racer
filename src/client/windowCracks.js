/**
 * The cockpit's window: faint reflections while it is sound, and cracks that say the cockpit itself is being
 * damaged. Drawn from photographs of broken laminated glass (the kind in a windscreen, which cracks but holds):
 *
 *   - one hit does it: a crushed white middle in a haze of fine splinters, and long cracks from there that
 *     bend gently, jog sideways here and there, and run on to the edge
 *   - a crack is a thin wall through the glass seen at a slant, so it is a bright line beside a dark one, and
 *     how bright depends on which way it faces. It thins out to nothing at its end
 *   - each piece between two cracks sits at its own slight angle, so the view jumps from one to the next
 *
 * It starts below FIRST condition, on the side the pod was hit from, and grows as things get worse, with a
 * second hit below SECOND and a third below THIRD, when the next knock could finish you. New cracks stop at old
 * ones. Every break is worked out afresh, so no two are alike. Mending the cockpit mends the window.
 *
 * At the very end, below OPEN, the middle breaks out along the cracks that are there: the pieces fly past you,
 * jagged ones are left standing round the edge, and the wind comes in. Only glass that the frame holds is left
 * (looseGlass.js).
 *
 * Stones and scraps only chip it (chipWindow), however many there are.
 *
 * It is cheap: the cracks are drawn into a picture only when they change. Each frame costs one copy of the
 * view, for the pieces to bend, and one plain pass over the pane; nothing at all while the window is sound.
 *
 * It stands just past the dashboard's edge and moves with it.
 */
import * as THREE from 'three';
import { clamp, lerp } from '../shared/utils.js';
import { audio } from './audio.js';
import { dropLoose } from './looseGlass.js';

const WIDTH = 3.4, HEIGHT = 1.3, FOOT = -0.46, DISTANCE = 0.96;   // the pane, at the eye
const PX = 800;                  // canvas pixels per unit, for the cracks
const BEND_PX = 400;             // and for how the pieces bend the view
const BEND = 0.01;               // the most a piece shifts the view behind it, as a share of the window's height
const FIRST = 0.8, SECOND = 0.45, THIRD = 0.22;
const OPEN = 0.12;               // below this the glass breaks out, along the cracks it already has
const STEP = 0.05;               // it is drawn again each time the condition moves by this much
const STRIDE = 0.03;             // length of the straight bits a crack is made of
const LIGHT = [0.5, 0.87];       // where the light comes from, across the pane

/** The hits, first to last: the condition below which each lands, the one it is at its worst at, how many cracks it has and how far they get. */
const HITS = [
  { below: FIRST, worst: 0.1, cracks: 34, from: 0.16, to: 2.6 },
  { below: SECOND, worst: 0.05, cracks: 24, from: 0.2, to: 1.1 },
  { below: THIRD, worst: 0, cracks: 20, from: 0.2, to: 0.7 },
];

/** The same "random" numbers every time for a seed, so a crack stays where it is as it grows. */
function seeded(seed) {
  let n = seed * 7919 + 13;
  return () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
}

/* ---------- The shape of a break ---------- */

/**
 * A hit: where it is (0, 0 is dead ahead) and its cracks, by angle. Each crack is a list of points, and the
 * share of the hit's reach it gets. A crack stops at one that was there before it (older: their points, by cell).
 */
function breakGlass({ cracks, to }, x, y, seed, older) {
  const random = seeded(seed), rays = [];
  for (let i = 0; i < cracks; i++) {
    let angle = ((i + 0.8 * (random() - 0.5)) / cracks) * Math.PI * 2, px = x, py = y, drift = 0;
    const heading = angle, share = random() < 0.4 ? 1 : 0.25 + 0.6 * random(), points = [[px, py]], bright = [];
    for (let far = 0; far < to * share; far += STRIDE) {
      drift = clamp(drift + (random() - 0.5) * 0.05, -0.09, 0.09);
      angle += drift + (heading - angle) * 0.06;
      const jog = far > 0.12 && random() < 0.035 ? (random() < 0.5 ? -0.8 : 0.8) : 0;
      px += Math.cos(angle + jog) * STRIDE; py += Math.sin(angle + jog) * STRIDE;
      bright.push(random());
      const met = far > 0.1 && older.get(cell(px, py));
      points.push(met || [px, py]);
      if (met || Math.abs(px) > WIDTH / 2 || py < FOOT || py > FOOT + HEIGHT) break;
    }
    rays.push({ points, bright, share, order: random(), tilt: [random() * 2 - 1, random() * 2 - 1, random()] });
  }
  return { x, y, seed, rays };
}
const cell = (x, y) => Math.floor(x / STRIDE) * 1000 + Math.floor(y / STRIDE);

/* ---------- What has hit it ---------- */

/** @type {ReturnType<typeof breakGlass>[]} */
let hits = [];
let side = 0;                    // which side the last knock came from, -1 the left to 1 the right

/** The pod took a knock from a side. If it cracks the window, that is where. */
export function knockWindow(from) { side = from; }

/** Lands the next hit: out to the side the knock came from, a different place and pattern every time. */
function land(at) {
  const spec = HITS[hits.length], older = new Map();
  hits.forEach((hit, i) => {
    const reach = reachOf(HITS[i], grownTo(HITS[i], at));
    for (const ray of hit.rays) for (const p of ray.points.slice(0, stepsOf(ray, reach) + 1)) older.set(cell(p[0], p[1]), p);
  });
  const way = Math.abs(side) > 0.2 ? Math.sign(side) : Math.random() < 0.5 ? -1 : 1;
  // Clear of the last one, and not dead ahead.
  let x = 0, y = 0;
  for (let i = 0; i < 12; i++) {
    x = way * (0.3 + 0.5 * Math.random()); y = 0.02 + 0.38 * Math.random();
    if (hits.every((hit) => Math.hypot(hit.x - x, hit.y - y) > 0.35)) break;
  }
  hits.push(breakGlass(spec, x, y, 1 + Math.floor(Math.random() * 1e5), older));
}

/** How far a hit has grown at a condition, 0 to 1, and how far its cracks reach then. */
const grownTo = (spec, at) => clamp((spec.below - at) / (spec.below - spec.worst), 0.05, 1);
const reachOf = (spec, grown) => lerp(spec.from, spec.to, grown * grown);
const stepsOf = (ray, reach) => Math.min(ray.points.length - 1, Math.floor(reach * ray.share / STRIDE));

/* ---------- Drawing it ---------- */

function sheet(px, options) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(WIDTH * px); canvas.height = Math.round(HEIGHT * px);
  const g = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d', options)), texture = new THREE.CanvasTexture(canvas);
  return { canvas, g, texture };
}
/** @type {{ lines: ReturnType<typeof sheet>, bend: ReturnType<typeof sheet>} | null} */
let drawn = null;                // made at the first crack

/** One stretch of crack: a bright sliver beside a dark one, w0 wide at one end and w1 at the other. */
function drawStretch(g, [x0, y0], [x1, y1], w0, w1, bright, strength) {
  const long = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / long, ny = (x1 - x0) / long;
  const facing = nx * LIGHT[0] + ny * LIGHT[1], lit = clamp(0.2 + 0.6 * Math.abs(facing) + 0.45 * (bright - 0.4), 0.1, 1);
  const s = facing < 0 ? -1 : 1;                      // the lit side is towards the light
  const sliver = (a, b, color) => {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(x0 + nx * a * w0, y0 + ny * a * w0); g.lineTo(x1 + nx * a * w1, y1 + ny * a * w1);
    g.lineTo(x1 + nx * b * w1, y1 + ny * b * w1); g.lineTo(x0 + nx * b * w0, y0 + ny * b * w0);
    g.fill();
  };
  sliver(-s * 1.1, 0, `rgba(24, 34, 32, ${(0.5 * strength).toFixed(3)})`);
  sliver(0, s * (0.5 + 0.7 * lit), `rgba(240, 250, 247, ${(lit * strength).toFixed(3)})`);
}

/** Splinters: a haze, hundreds of hair-fine cracks, and the crushed middle. size: radius of the haze, in pixels. */
function drawCrush(g, cx, cy, size, random) {
  const haze = g.createRadialGradient(cx, cy, 0, cx, cy, size);
  haze.addColorStop(0, 'rgba(226, 240, 236, 0.75)'); haze.addColorStop(0.18, 'rgba(205, 225, 219, 0.4)');
  haze.addColorStop(0.5, 'rgba(190, 214, 207, 0.12)'); haze.addColorStop(1, 'rgba(190, 214, 207, 0)');
  g.fillStyle = haze;
  g.fillRect(cx - size, cy - size, size * 2, size * 2);
  for (let i = 0; i < 150; i++) {
    const a = random() * Math.PI * 2, from = size * 0.5 * random() ** 2, to = from + size * (0.1 + 0.5 * random()), turn = a + (random() - 0.5) * 0.12;
    drawStretch(g, [cx + Math.cos(a) * from, cy + Math.sin(a) * from], [cx + Math.cos(turn) * to, cy + Math.sin(turn) * to], 0.9, 0.2, random(), 0.65);
  }
  for (let i = 0; i < 130; i++) {
    const a = random() * Math.PI * 2, r = size * 0.24 * Math.sqrt(random()), x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r, s = size * (0.012 + 0.035 * random());
    g.fillStyle = random() < 0.3 ? `rgba(36, 52, 48, ${0.3 + 0.4 * random()})` : `rgba(248, 255, 253, ${0.35 + 0.6 * random()})`;
    g.beginPath();
    for (let k = 0; k < 3; k++) { const t = a + k * 2.1 + random(); g.lineTo(x + Math.cos(t) * s, y + Math.sin(t) * s); }
    g.fill();
  }
}

/** Draws a hit grown to a share (0 to 1) of its worst. */
function drawHit(hit, spec, grown) {
  const { lines: { g }, bend: { g: b } } = drawn;
  const random = seeded(hit.seed + 1), reach = reachOf(spec, grown), few = lerp(0.4, 1, grown);
  /** A point of the pane in a sheet's pixels. @returns {[number, number]} */
  const at = ([x, y], px) => [(x + WIDTH / 2) * px, (FOOT + HEIGHT - y) * px];
  const shown = hit.rays.map((ray) => ({ ...ray, steps: stepsOf(ray, reach) })).filter((ray) => ray.order < few);

  // The pieces: from one crack to the next, as far as the shorter of the two.
  shown.forEach((ray, i) => {
    const next = shown[(i + 1) % shown.length], steps = Math.min(ray.steps, next.steps);
    const [tx, ty, glint] = ray.tilt, level = (v) => Math.round(128 + 127 * v);
    b.fillStyle = `rgb(${level(tx)}, ${level(ty)}, ${Math.round(18 * Math.max(0, glint - 0.55) / 0.45)})`;
    b.beginPath();
    for (let k = 0; k <= steps; k++) b.lineTo(...at(ray.points[k], BEND_PX));
    for (let k = steps; k >= 0; k--) b.lineTo(...at(next.points[k], BEND_PX));
    b.fill();
    // Here and there a short crack across, from one long one to the next. Closer together nearer the hit.
    for (let k = 3; k < steps; k++) {
      if (random() > 0.5 / k) continue;
      const over = Math.min(steps, Math.max(1, k + Math.round((random() - 0.5) * 3)));
      const p = at(ray.points[k], PX), q = at(next.points[over], PX);
      const mid = /** @type {[number, number]} */ ([(p[0] + q[0]) / 2 + (random() - 0.5) * 10, (p[1] + q[1]) / 2 + (random() - 0.5) * 10]);
      const bright = random();
      drawStretch(g, p, mid, 1.3, 0.9, bright, 0.8); drawStretch(g, mid, q, 0.9, 1.3, bright, 0.8);
    }
  });
  // The long cracks, thinning to nothing.
  for (const ray of shown) {
    for (let k = 0; k < ray.steps; k++) {
      const width = (s) => 0.35 + (1.2 + 1.2 * ray.share) * Math.sqrt(1 - s / ray.steps);
      drawStretch(g, at(ray.points[k], PX), at(ray.points[k + 1], PX), width(k), width(k + 1), ray.bright[k >> 2], 0.9);
    }
  }
  drawCrush(g, ...at([hit.x, hit.y], PX), lerp(0.05, 0.17, grown) * PX, random);
}

/* ---------- Breaking out ---------- */

const FARTHEST_OUT = [[0.42, 0.72], [0.22, 0.42], [0.18, 0.32]];   // how far from each hit the pieces are gone, least and most
const AIR = 255;                 // what marks a place without glass in the sheet that bends the view (blue)
const STANDING = 0.2;            // share of the pieces that are left standing further in than the rest

/** Takes the pieces round a hit out of both sheets, and draws the broken edge that is left. Returns the pieces, in the crack sheet's pixels. */
function breakOut(hit, spec, which) {
  const [least, most] = FARTHEST_OUT[which];
  const { lines: { g }, bend: { g: b } } = drawn, random = seeded(hit.seed + 2), reach = reachOf(spec, 1);
  const at = ([x, y]) => /** @type {[number, number]} */ ([(x + WIDTH / 2) * PX, (FOOT + HEIGHT - y) * PX]);
  const { rays } = hit;
  // How many steps out each piece is gone, one crack to the next, and where its broken end juts to.
  const gone = rays.map((ray, i) => {
    const next = rays[(i + 1) % rays.length], far = (random() < STANDING ? least * (0.45 + 0.35 * random()) : lerp(least, most, random())) / STRIDE;
    return Math.max(1, Math.min(Math.floor(far), stepsOf(ray, reach), stepsOf(next, reach)));
  });
  const ends = rays.map((ray, i) => {
    const from = at(ray.points[gone[i]]), to = at(rays[(i + 1) % rays.length].points[gone[i]]), jut = (random() - 0.5) * 0.5, along = 0.3 + 0.4 * random();
    return [from, /** @type {[number, number]} */ ([lerp(from[0], to[0], along) + (to[1] - from[1]) * jut, lerp(from[1], to[1], along) - (to[0] - from[0]) * jut]), to];
  });
  const out = rays.map((ray, i) => {
    const next = rays[(i + 1) % rays.length], piece = new Path2D();
    for (let k = 0; k <= gone[i]; k++) piece.lineTo(...at(ray.points[k]));
    piece.lineTo(ends[i][1][0], ends[i][1][1]);
    for (let k = gone[i]; k >= 0; k--) piece.lineTo(...at(next.points[k]));
    piece.closePath();
    return piece;
  });
  g.save(); g.globalCompositeOperation = 'destination-out'; g.fillStyle = g.strokeStyle = '#000'; g.lineWidth = 3;
  b.save(); b.scale(BEND_PX / PX, BEND_PX / PX); b.fillStyle = b.strokeStyle = `rgb(128, 128, ${AIR})`; b.lineWidth = 3;
  for (const piece of out) { g.fill(piece); g.stroke(piece); b.fill(piece); b.stroke(piece); }
  g.restore(); b.restore();
  // The edge left: across the end of each piece, and down the sides of the ones that stand further in.
  rays.forEach((ray, i) => {
    const before = gone[(i + rays.length - 1) % rays.length], bright = 0.5 + 0.5 * random();
    drawStretch(g, ends[i][0], ends[i][1], 3.2, 3.8, bright, 1); drawStretch(g, ends[i][1], ends[i][2], 3.8, 3.2, bright, 1);
    for (let k = Math.min(before, gone[i]); k < Math.max(before, gone[i]); k++) drawStretch(g, at(ray.points[k]), at(ray.points[k + 1]), 3.4, 3.4, bright, 1);
  });
  return out;
}

const LOOSE_PX = 160;            // grid cells per unit, for working out what is still held
/** @type {ReturnType<typeof sheet> | null} */
let standing = null;             // the glass that is left, on that grid: opaque where there is none

/** Lets go of what the holes leave hanging. Returns what says whether a place (in the crack sheet's pixels) is open. */
function dropHanging(holes) {
  standing ??= sheet(LOOSE_PX, { willReadFrequently: true });
  const { canvas: { width: w, height: h }, g: s } = standing, up = PX / LOOSE_PX;
  s.clearRect(0, 0, w, h);
  s.save(); s.scale(1 / up, 1 / up); s.lineWidth = 3;
  for (const hole of holes) { s.fill(hole); s.stroke(hole); }
  s.restore();
  // Usually nothing falls the second time, but a snap can cut off a sliver beside it.
  let left = dropOnce();
  for (let again = 0; again < 3 && left.fell; again++) left = dropOnce();
  return (x, y) => !left.isGlass(Math.floor(x / up), Math.floor(y / up));
}

/** Takes what isn't held out of both sheets and the grid, and draws the edge where a shard snapped. */
function dropOnce() {
  const { canvas: { width: w, height: h }, g: s } = standing, { lines: { g }, bend: { g: b } } = drawn, up = PX / LOOSE_PX;
  const image = s.getImageData(0, 0, w, h), there = new Uint8Array(w * h);
  for (let i = 0; i < there.length; i++) there[i] = image.data[i * 4 + 3] < 128 ? 1 : 0;
  const before = there.slice(), snaps = dropLoose(there, w, h);
  const isGlass = (x, y) => x >= 0 && y >= 0 && x < w && y < h && there[y * w + x] === 1;
  // Cells a snap runs through are cut along the line itself, below.
  const snapped = new Set(), cuts = [];
  for (const [[ax, ay], [bx, by]] of snaps) {
    const long = Math.hypot(bx - ax, by - ay) || 1, tx = (bx - ax) / long, ty = (by - ay) / long, mx = (ax + bx) / 2, my = (ay + by) / 2;
    const stands = (way) => { let n = 0; for (let k = 2; k < 5; k++) if (isGlass(Math.round(mx - ty * k * way), Math.round(my + tx * k * way))) n++; return n; };
    const one = stands(1), other = stands(-1), way = one > other ? -1 : 1;
    if (!one && !other) continue;              // it all went
    /** A point by the line: past its end by so much, and out from it on the side that fell. */
    const at = (x, y, past, out) => /** @type {[number, number]} */ ([(x + 0.5 + tx * past - ty * way * out) * up, (y + 0.5 + ty * past + tx * way * out) * up]);
    cuts.push({ fell: [at(ax, ay, -1, 0), at(bx, by, 1, 0), at(bx, by, 1, 3), at(ax, ay, -1, 3)], edge: [at(ax, ay, 0, 0), at(bx, by, 0, 0)] });
    const steps = Math.ceil(Math.hypot(bx - ax, by - ay));
    for (let k = 0; k <= steps; k++) for (let j = 0; j < 9; j++) snapped.add((Math.round(lerp(ay, by, k / steps)) + Math.floor(j / 3) - 1) * w + Math.round(lerp(ax, bx, k / steps)) + (j % 3) - 1);
  }
  // Everything goes but the glass left, its ragged edge, and the bright line drawn along that, up to two cells out.
  const touches = (x, y) => isGlass(x - 1, y) || isGlass(x + 1, y) || isGlass(x, y - 1) || isGlass(x, y + 1);
  const nearGlass = (x, y) => { for (let k = 0; k < 25; k++) if (isGlass(x + (k % 5) - 2, y + Math.floor(k / 5) - 2)) return true; return false; };
  const noPiece = new Path2D(), noLine = new Path2D();
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i++) {
      if (there[i]) continue;
      const fell = before[i] && !snapped.has(i);
      if (fell || !touches(x, y)) {
        noPiece.rect(x * up, y * up, up, up);
        if (fell || before[i] || !nearGlass(x, y)) noLine.rect(x * up, y * up, up, up);
      }
    }
  }
  g.save(); g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000';
  b.save(); b.scale(BEND_PX / PX, BEND_PX / PX); b.fillStyle = `rgb(128, 128, ${AIR})`;
  s.save(); s.scale(1 / up, 1 / up);
  g.fill(noLine); b.fill(noPiece); s.fill(noPiece);
  // Where one snapped: cut clean along the line, on the side that fell.
  for (const { fell } of cuts) {
    const cut = new Path2D();
    for (const [x, y] of fell) cut.lineTo(x, y);
    g.fill(cut); b.fill(cut); s.fill(cut);
  }
  g.restore(); b.restore(); s.restore();
  for (const { edge } of cuts) drawStretch(g, edge[0], edge[1], 3.4, 3.4, 0.8, 1);
  return { isGlass, fell: before.some((was, i) => was && !there[i]) };
}

/* ---------- The pane ---------- */

const view = new THREE.FramebufferTexture(1, 1);     // what has been drawn so far this frame, to bend
const size = new THREE.Vector2(), corner = new THREE.Vector2();
const glass = new THREE.ShaderMaterial({
  uniforms: { lines: { value: null }, bend: { value: null }, view: { value: view }, size: { value: size }, most: { value: BEND }, pane: { value: new THREE.Vector2(WIDTH, HEIGHT) }, dirt: { value: 0 } },
  vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D lines, bend, view; uniform vec2 size; uniform float most; uniform vec2 pane; uniform float dirt; varying vec2 at;
    void main() {
      vec3 piece = texture2D(bend, at).rgb;
      vec2 tilt = (piece.xy * 255.0 - 128.0) / 127.0;
      // Not over the rev counters, which stand on this side of the glass and would be seen twice.
      vec2 place = (at - 0.5) * pane;
      tilt *= max(smoothstep(0.14, 0.3, abs(place.x)), smoothstep(-0.32, -0.2, place.y));
      vec2 seen = gl_FragCoord.xy / size + tilt * most * vec2(size.y / size.x, 1.0);
      vec4 crack = texture2D(lines, at);
      // Glass left standing is dusty and a little green, so the open part shows up clear beside it.
      vec3 behind = piece.b > 0.5 ? texture2D(view, seen).rgb : mix(texture2D(view, seen).rgb + piece.b, vec3(0.62, 0.72, 0.68), dirt);
      gl_FragColor = vec4(mix(behind, crack.rgb, crack.a), 1.0);
    }`,
  transparent: true, depthWrite: false, fog: false, toneMapped: false,
});
const pane = new THREE.PlaneGeometry(WIDTH, HEIGHT);
const broken = new THREE.Mesh(pane, glass);
broken.renderOrder = 10;         // after smoke and glow, which are outside
broken.visible = false;
broken.onBeforeRender = (renderer) => {
  renderer.getDrawingBufferSize(size);
  const image = /** @type {any} */ (view.image);
  if (image.width !== size.x || image.height !== size.y) { view.dispose(); image.width = size.x; image.height = size.y; view.needsUpdate = true; }
  renderer.copyFramebufferToTexture(corner, view);
};

/** Soft bands of sky in the glass, so there is a window there before it breaks. */
const reflections = (() => {
  const canvas = document.createElement('canvas');
  canvas.width = 340; canvas.height = 130;
  const g = canvas.getContext('2d');
  g.transform(1, 0, -0.55, 1, 0, 0);
  for (const [x, w, a] of [[95, 34, 0.1], [136, 9, 0.07], [292, 52, 0.09], [352, 12, 0.06]]) {
    const band = g.createLinearGradient(x, 0, x + w, 0);
    band.addColorStop(0, 'rgba(255, 248, 232, 0)'); band.addColorStop(0.25, `rgba(255, 248, 232, ${a})`);
    band.addColorStop(0.8, `rgba(255, 248, 232, ${a * 0.7})`); band.addColorStop(1, 'rgba(255, 248, 232, 0)');
    g.fillStyle = band;
    g.fillRect(x, 0, w, 130);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(pane, new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, fog: false, toneMapped: false }));
  mesh.renderOrder = 11;
  return mesh;
})();

/* ---------- Chips ---------- */

// Stones and scraps leave chips: a few small ones, which never grow. Only the cockpit's condition does worse.
const MOST_CHIPS = 10, CHIP_KINDS = 3;
const chips = [];                // small panes over the big one, made when the first stone hits
let chipped = 0;

/** A chip: a crushed dot with a few short legs. */
function drawChip(kind) {
  const canvas = document.createElement('canvas'), random = seeded(kind + 401);
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d'), legs = 3 + kind;
  for (let i = 0; i < legs; i++) {
    const a = ((i + 0.6 * random()) / legs) * Math.PI * 2, long = 10 + 18 * random();
    drawStretch(g, [32, 32], [32 + Math.cos(a) * long, 32 + Math.sin(a) * long], 2.2, 0.3, random(), 0.9);
  }
  g.fillStyle = 'rgba(20, 28, 26, 0.55)'; g.beginPath(); g.arc(33, 33.5, 6.5, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(238, 248, 245, 0.85)'; g.beginPath(); g.arc(32, 32, 5, 0, Math.PI * 2); g.fill();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, fog: false, toneMapped: false });
}

/** A stone or a scrap off something hits the window. */
export function chipWindow() {
  if (chipped >= MOST_CHIPS) return;
  if (!chips.length) {
    const kinds = Array.from({ length: CHIP_KINDS }, (_, i) => drawChip(i)), plane = new THREE.PlaneGeometry(0.045, 0.045);
    for (let i = 0; i < MOST_CHIPS; i++) {
      const chip = new THREE.Mesh(plane, kinds[i % CHIP_KINDS]);
      chip.renderOrder = 12;
      windowPane.add(chip);
      chips.push(chip);
    }
  }
  const chip = chips[chipped++];
  chip.position.set((Math.random() - 0.5) * 2, FOOT + 0.36 + 0.55 * Math.random() - (FOOT + HEIGHT / 2), 0.001);
  chip.rotation.z = Math.random() * Math.PI * 2;
  chip.scale.setScalar(0.6 + 0.7 * Math.random());
  chip.visible = true;
}

/** Chips in the glass that has gone go with it. */
function dropChips(isAir) {
  for (const chip of chips) {
    const x = (chip.position.x + WIDTH / 2) * PX, y = (HEIGHT / 2 - chip.position.y) * PX;
    if (isAir(x, y)) chip.visible = false;
  }
}

/* ---------- Pieces flying past ---------- */

const PIECES = 40, FLIGHT = 0.7; // seconds
const flying = new THREE.InstancedMesh(new THREE.CircleGeometry(0.03, 3), new THREE.MeshBasicMaterial({ color: 0xe8f4f0, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false, fog: false, toneMapped: false }), PIECES);
flying.renderOrder = 13;
flying.frustumCulled = false;
flying.visible = false;
const pieces = Array.from({ length: PIECES }, () => ({ at: new THREE.Vector3(), v: new THREE.Vector3(), turn: new THREE.Vector3(), size: 1 }));
const _piece = new THREE.Object3D();
let flown = FLIGHT;

function throwPieces() {
  const [{ x, y }] = hits;
  for (const p of pieces) {
    const a = Math.random() * Math.PI * 2, r = 0.6 * Math.sqrt(Math.random());
    p.at.set(x + Math.cos(a) * r, y - FOOT - HEIGHT / 2 + Math.sin(a) * r * 0.7, 0);
    p.v.set(Math.cos(a) * 0.7, Math.sin(a) * 0.5 + 0.3, 1 + 2.2 * Math.random());
    p.turn.set(Math.random() * 14, Math.random() * 14, Math.random() * 14);
    p.size = 0.4 + 1.6 * Math.random() ** 2;
  }
  flown = 0;
}
function flyPieces(dt) {
  flying.visible = flown < FLIGHT;
  if (!flying.visible) return;
  flown += dt;
  pieces.forEach((p, i) => {
    p.v.y -= 3 * dt;
    p.at.addScaledVector(p.v, dt);
    _piece.position.copy(p.at);
    _piece.rotation.set(p.turn.x * flown, p.turn.y * flown, p.turn.z * flown);
    _piece.scale.setScalar(p.size);
    _piece.updateMatrix();
    flying.setMatrixAt(i, _piece.matrix);
  });
  flying.instanceMatrix.needsUpdate = true;
}

/** A new window: every race starts with one, though not without the cracks of a cockpit that is still damaged. */
export function newWindow() {
  for (const chip of chips) chip.visible = false;
  chipped = 0;
}

/** The window, for the dashboard to carry. */
export const windowPane = new THREE.Group();
windowPane.add(broken, reflections, flying);
windowPane.position.set(0, FOOT + HEIGHT / 2, -DISTANCE);

let shown = 1;
let open = false;                // broken out
let looked = 0;                  // when it was last looked through, so sitting down behind an open one doesn't break it again
/** Every frame in the cockpit. integrity: its condition, 1 sound to 0 gone. */
export function crackWindow(integrity, dt = 0) {
  const watched = performance.now() - looked < 300;
  looked = performance.now();
  flyPieces(dt);
  const at = Math.ceil(integrity / STEP - 1e-6) * STEP;
  if (at === shown) return;
  if (at > shown) newWindow();     // mended
  shown = at;
  const due = HITS.filter((spec) => at < spec.below - 1e-6).length;
  hits.length = Math.min(hits.length, due);              // mended
  while (hits.length < due) land(at);
  const wasOpen = open;
  open = at < OPEN;
  broken.visible = due > 0;
  reflections.visible = !open;
  glass.uniforms.dirt.value = open ? 0.24 : 0;
  if (!due) return;
  drawn ??= { lines: sheet(PX), bend: sheet(BEND_PX) };
  const { lines, bend } = drawn;
  glass.uniforms.lines.value = lines.texture; glass.uniforms.bend.value = bend.texture;
  lines.g.clearRect(0, 0, lines.canvas.width, lines.canvas.height);
  bend.g.fillStyle = 'rgb(128, 128, 0)';
  bend.g.fillRect(0, 0, bend.canvas.width, bend.canvas.height);
  hits.forEach((hit, i) => drawHit(hit, HITS[i], grownTo(HITS[i], at)));
  if (open) {
    /** @type {Path2D[]} */
    const gone = [];
    hits.forEach((hit, i) => {
      const before = gone.length;
      gone.push(...breakOut(hit, HITS[i], i));
      // No broken edges hanging in a hole that was there already.
      lines.g.save(); lines.g.globalCompositeOperation = 'destination-out'; lines.g.fillStyle = '#000';
      for (const piece of gone.slice(0, before)) lines.g.fill(piece);
      lines.g.restore();
    });
    dropChips(dropHanging(gone));
    if (!wasOpen && watched) { throwPieces(); audio.shatter(); }
  }
  lines.texture.needsUpdate = bend.texture.needsUpdate = true;
}
/** Whether any of it is cracked. */
export const isCracked = () => broken.visible;
/** Whether it has broken out, and lets the wind in. */
export const isOpen = () => open;
