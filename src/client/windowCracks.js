/**
 * The cockpit's window, which you only notice once it cracks: the sign, in the cockpit view, that the
 * cockpit itself is being damaged. A sound one is clear. Below FIRST condition a star breaks out in a corner,
 * then more, spreading inwards as it gets worse. The last is in the middle, when the next knock could finish you.
 *
 * It stands just past the dashboard's edge and moves with it. Mending the cockpit (a pit crew) mends it.
 */
import * as THREE from 'three';
import { seeded } from './engineGauge.js';
import { clamp } from '../shared/utils.js';

const WIDTH = 3.4, HEIGHT = 1.2, FOOT = -0.42, DISTANCE = 0.96;   // the pane, at the eye
const PX = 600;                                                   // canvas pixels per unit
/** Where it breaks: x and y at the pane (0, 0 is dead ahead), and the condition below which it does. */
const STARS = [
  { x: 0.66, y: 0.14, below: 0.8, size: 0.34 },
  { x: -0.82, y: 0.1, below: 0.65, size: 0.42 },
  { x: -0.36, y: 0.46, below: 0.5, size: 0.42 },
  { x: 0.36, y: 0.4, below: 0.35, size: 0.4 },
  { x: 0.1, y: 0.2, below: 0.2, size: 0.5 },
];
const STEP = 0.05;               // it is drawn again each time the condition moves by this much

const canvas = document.createElement('canvas');
canvas.width = WIDTH * PX; canvas.height = HEIGHT * PX;
const g = canvas.getContext('2d'), texture = new THREE.CanvasTexture(canvas);
texture.colorSpace = THREE.SRGBColorSpace;
/** The pane, for the dashboard to carry. */
export const windowPane = new THREE.Mesh(new THREE.PlaneGeometry(WIDTH, HEIGHT),
  new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, fog: false, toneMapped: false }));
windowPane.position.set(0, FOOT + HEIGHT / 2, -DISTANCE);
windowPane.renderOrder = 10;     // over smoke and glow, which are outside
windowPane.visible = false;

/** A line from point to point. */
const join = (path, ...points) => points.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));

/** Cracks run out from the middle, forking, with rings of splinters between them. grown: 0 just broken, 1 full size. */
function drawStar(star, index, grown) {
  const random = seeded(index * 31 + 7), cx = (star.x + WIDTH / 2) * PX, cy = (FOOT + HEIGHT - star.y) * PX;
  const reach = star.size * PX * (0.35 + 0.65 * grown), arms = 9 + Math.floor(random() * 4), rays = [];
  const lines = new Path2D(), shards = new Path2D();
  for (let i = 0; i < arms; i++) {
    let angle = ((i + random() * 0.7) / arms) * Math.PI * 2, x = cx, y = cy;
    const long = reach * (0.45 + 0.55 * random()), ray = [[x, y]];
    lines.moveTo(x, y);
    for (let k = 1; k <= 5; k++) {
      angle += (random() - 0.5) * 0.24;
      x += Math.cos(angle) * long / 5; y += Math.sin(angle) * long / 5;
      lines.lineTo(x, y);
      ray.push([x, y]);
      if (random() < 0.3) {
        const fork = angle + (random() < 0.5 ? -0.7 : 0.7), far = long * 0.22 * random();
        lines.lineTo(x + Math.cos(fork) * far, y + Math.sin(fork) * far);
        lines.moveTo(x, y);
      }
    }
    rays.push(ray);
  }
  rays.forEach((ray, i) => {
    const next = rays[(i + 1) % arms];
    for (let k = 1; k <= 3; k++) {
      if (random() < 0.25 * k) continue;
      join(lines, ray[k], next[k]);
      if (random() < 0.5) join(shards, ray[k - 1], ray[k], next[k]);
    }
  });
  g.fillStyle = 'rgba(255, 255, 255, 0.13)';
  g.fill(shards);
  // A dark edge beside each bright one, so they show against sky and rock alike.
  g.translate(1.5, 2);
  g.strokeStyle = 'rgba(30, 20, 14, 0.5)'; g.lineWidth = 2.6; g.stroke(lines);
  g.translate(-1.5, -2);
  g.strokeStyle = 'rgba(255, 255, 255, 0.75)'; g.lineWidth = 1.7; g.stroke(lines);
}

let drawn = 1;
/** integrity: the cockpit's condition, 1 sound to 0 gone. */
export function crackWindow(integrity) {
  const at = Math.ceil(integrity / STEP - 1e-6) * STEP;
  if (at === drawn) return;
  drawn = at;
  const broken = STARS.filter((star) => at < star.below - 1e-6);
  windowPane.visible = broken.length > 0;
  if (!broken.length) return;
  g.clearRect(0, 0, canvas.width, canvas.height);
  broken.forEach((star, i) => drawStar(star, i, clamp((star.below - at) / 0.4, 0, 1)));
  texture.needsUpdate = true;
}
