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
 * It starts below FIRST condition and grows out of the same hit as things get worse, with a second hit below
 * SECOND and a third below THIRD, when the next knock could finish you. Mending the cockpit mends the window.
 *
 * It stands just past the dashboard's edge and moves with it.
 */
import * as THREE from 'three';
import { clamp, lerp } from '../shared/utils.js';

const WIDTH = 3.4, HEIGHT = 1.3, FOOT = -0.46, DISTANCE = 0.96;   // the pane, at the eye
const PX = 800;                  // canvas pixels per unit, for the cracks
const BEND_PX = 400;             // and for how the pieces bend the view
const BEND = 0.01;               // the most a piece shifts the view behind it, as a share of the window's height
const FIRST = 0.8, SECOND = 0.45, THIRD = 0.22;
const STEP = 0.05;               // it is drawn again each time the condition moves by this much
const STRIDE = 0.03;             // length of the straight bits a crack is made of
const LIGHT = [0.5, 0.87];       // where the light comes from, across the pane

/** Where the hits land (0, 0 is dead ahead), how many cracks run from each, and how far they get. */
const HITS = [
  { x: -0.5, y: 0.27, below: FIRST, worst: 0.1, cracks: 34, from: 0.16, to: 2.6, seed: 11 },
  { x: 0.7, y: 0.1, below: SECOND, worst: 0.05, cracks: 24, from: 0.2, to: 1.1, seed: 29 },
  { x: 0.2, y: 0.34, below: THIRD, worst: 0, cracks: 20, from: 0.2, to: 0.7, seed: 53 },
];

/** The same "random" numbers every time for a seed, so a crack stays where it is as it grows. */
function seeded(seed) {
  let n = seed * 7919 + 13;
  return () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
}

/* ---------- The shape of a break ---------- */

/** The cracks of a hit, by angle. Each is a list of points, and how much of the hit's reach it gets (share). */
function breakGlass({ x, y, cracks, to, seed }) {
  const random = seeded(seed), rays = [];
  for (let i = 0; i < cracks; i++) {
    let angle = ((i + 0.8 * (random() - 0.5)) / cracks) * Math.PI * 2, px = x, py = y, drift = 0;
    const heading = angle, share = random() < 0.4 ? 1 : 0.25 + 0.6 * random(), points = [[px, py]], bright = [];
    for (let far = 0; far < to * share; far += STRIDE) {
      drift = clamp(drift + (random() - 0.5) * 0.05, -0.09, 0.09);
      angle += drift + (heading - angle) * 0.06;
      const jog = far > 0.12 && random() < 0.035 ? (random() < 0.5 ? -0.8 : 0.8) : 0;
      px += Math.cos(angle + jog) * STRIDE; py += Math.sin(angle + jog) * STRIDE;
      points.push([px, py]);
      bright.push(random());
    }
    rays.push({ points, bright, share, order: random() });
  }
  return { rays, tilts: rays.map(() => [random() * 2 - 1, random() * 2 - 1, random()]) };
}

/* ---------- Drawing it ---------- */

function sheet(px) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(WIDTH * px); canvas.height = Math.round(HEIGHT * px);
  const g = canvas.getContext('2d'), texture = new THREE.CanvasTexture(canvas);
  return { canvas, g, texture };
}
/** @type {{ lines: ReturnType<typeof sheet>, bend: ReturnType<typeof sheet>, broken: ReturnType<typeof breakGlass>[] } | null} */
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
function drawHit(hit, { rays, tilts }, grown) {
  const { lines: { g }, bend: { g: b } } = drawn;
  const random = seeded(hit.seed + 1), reach = lerp(hit.from, hit.to, grown * grown), few = lerp(0.4, 1, grown);
  /** A point of the pane in a sheet's pixels. @returns {[number, number]} */
  const at = ([x, y], px) => [(x + WIDTH / 2) * px, (FOOT + HEIGHT - y) * px];
  const shown = rays.map((ray, i) => ({ ...ray, tilt: tilts[i], steps: Math.min(ray.points.length - 1, Math.floor(reach * ray.share / STRIDE)) })).filter((ray) => ray.order < few);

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

/* ---------- The pane ---------- */

const view = new THREE.FramebufferTexture(1, 1);     // what has been drawn so far this frame, to bend
const size = new THREE.Vector2(), corner = new THREE.Vector2();
const glass = new THREE.ShaderMaterial({
  uniforms: { lines: { value: null }, bend: { value: null }, view: { value: view }, size: { value: size }, most: { value: BEND }, pane: { value: new THREE.Vector2(WIDTH, HEIGHT) } },
  vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D lines, bend, view; uniform vec2 size; uniform float most; uniform vec2 pane; varying vec2 at;
    void main() {
      vec3 piece = texture2D(bend, at).rgb;
      vec2 tilt = (piece.xy * 255.0 - 128.0) / 127.0;
      // Not over the rev counters, which stand on this side of the glass and would be seen twice.
      vec2 place = (at - 0.5) * pane;
      tilt *= max(smoothstep(0.14, 0.3, abs(place.x)), smoothstep(-0.32, -0.2, place.y));
      vec2 seen = gl_FragCoord.xy / size + tilt * most * vec2(size.y / size.x, 1.0);
      vec4 crack = texture2D(lines, at);
      gl_FragColor = vec4(mix(texture2D(view, seen).rgb + piece.b, crack.rgb, crack.a), 1.0);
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

/** The window, for the dashboard to carry. */
export const windowPane = new THREE.Group();
windowPane.add(broken, reflections);
windowPane.position.set(0, FOOT + HEIGHT / 2, -DISTANCE);

let shown = 1;
/** integrity: the cockpit's condition, 1 sound to 0 gone. */
export function crackWindow(integrity) {
  const at = Math.ceil(integrity / STEP - 1e-6) * STEP;
  if (at === shown) return;
  shown = at;
  const hits = HITS.filter((hit) => at < hit.below - 1e-6);
  broken.visible = hits.length > 0;
  if (!hits.length) return;
  drawn ??= { lines: sheet(PX), bend: sheet(BEND_PX), broken: HITS.map(breakGlass) };
  const { lines, bend } = drawn;
  glass.uniforms.lines.value = lines.texture; glass.uniforms.bend.value = bend.texture;
  lines.g.clearRect(0, 0, lines.canvas.width, lines.canvas.height);
  bend.g.fillStyle = 'rgb(128, 128, 0)';
  bend.g.fillRect(0, 0, bend.canvas.width, bend.canvas.height);
  hits.forEach((hit, i) => drawHit(hit, drawn.broken[i], clamp((hit.below - at) / (hit.below - hit.worst), 0.05, 1)));
  lines.texture.needsUpdate = bend.texture.needsUpdate = true;
}
/** Whether any of it is cracked. */
export const isCracked = () => broken.visible;
