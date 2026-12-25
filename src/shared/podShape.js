/**
 * The shape a pod has for other pods: a rounded bar for each engine and one for the cockpit, where they are drawn
 * and as fat as they are drawn, worked out from the pod's own spec, and a thin one across between the engines.
 *
 * The gaps between them are open. You can put an engine in behind another pod's, alongside its cockpit, and lean on
 * it, or run with your engines either side of it. The tethers to the cockpit have no shape: engines pass through
 * them. The one between the engines does, or a pod could come down with an engine between another's two and the
 * other's cockpit behind it, and neither could get away. The bars have round ends, so pods slide off each other instead of catching on a corner.
 * Fins, wings and whatever is bolted on don't count, and may clip a little.
 *
 * Walls and rocks don't use it. They have the smaller circles in config.js, the same for every pod, so no pod
 * finds a track tighter than another does.
 */

import { mostGive, offsetOf } from './podGive.js';

/** Engines are drawn this much further out than spec.engine.spacing, which the race uses for handling and jet wash. */
export const EXTRA_GAP = 0.45;
/** What stands out all round an engine's body: tanks, pipes and clamps. */
const DRESSING = 0.25;
/** How far an engine goes on past its body: the intake in front, the nozzle behind. */
const INTAKE = 0.6, NOZZLE = 0.3;
/** Half the width of a cockpit. They are all about as wide. */
const COCKPIT_HALF = 1.05;
/** A pod this far above another is clear of it. */
const CLEAR_HEIGHT = 1.6;
/** This far inside another pod's outline (units), a part is in amongst its parts. Less is only leaning on it. */
const IN_AMONGST = 0.8;
/** What ties the two engines together, halfway along them. */
const COUPLING = 0.5;

/** @type {WeakMap<object, ReturnType<typeof makeShape>>} */
const shapes = new WeakMap();

function makeShape(spec) {
  const { length, bodyRadius, spacing } = spec.engine, { distance } = spec.cockpit;
  const side = spacing + EXTRA_GAP, r = bodyRadius + DRESSING, mid = distance * 0.4;
  const front = mid + length / 2 + INTAKE, tail = mid - length / 2 - NOZZLE;
  const back = distance * 0.6 + spec.cockpit.length / 2, nose = -distance * 0.6 + spec.cockpit.length / 2;
  // from, to: where the bar's middle line starts and ends, forward of the pod's middle. side: how far to the right it is.
  // across: a bar that lies across the pod instead reaches this far either way.
  const bars = [
    { part: 'engineL', side: -side, from: tail + r, to: front - r, r },
    { part: 'engineR', side, from: tail + r, to: front - r, r },
    { part: 'coupling', side: 0, from: mid, to: mid, r: COUPLING, across: side },
    { part: 'cockpit', side: 0, from: Math.min(-back + COCKPIT_HALF, -distance * 0.6), to: Math.max(nose - COCKPIT_HALF, -distance * 0.6), r: COCKPIT_HALF },
  ];
  return { bars, half: side + r, front, back, reach: Math.hypot(side, Math.max(front, back)) + r };
}

/** A pod's shape: { bars, half: half its width, front, back: how far it goes from its middle, reach: no part of it is further from the middle }. */
export function podShape(spec) {
  let shape = shapes.get(spec);
  if (!shape) shapes.set(spec, shape = makeShape(spec));
  return shape;
}

/** A pod's bars where they are now: middle line from (ax, ay) to (bx, by). */
export function podBars(pod) {
  const fx = Math.cos(pod.heading), fy = Math.sin(pod.heading);
  return podShape(pod.spec).bars.map(({ part, side: rest, from, to, r, across = 0 }) => {
    const side = rest + offsetOf(pod, part);
    return { part, r, ax: pod.x + fx * from - fy * (side - across), ay: pod.y + fy * from + fx * (side - across), bx: pod.x + fx * to - fy * (side + across), by: pod.y + fy * to + fx * (side + across) };
  });
}

const clamp01 = (v) => Math.max(0, Math.min(1, v));

/** The nearest points of two bars' middle lines, p's then q's: [x, y, x, y]. */
function nearest(p, q) {
  const ux = p.bx - p.ax, uy = p.by - p.ay, vx = q.bx - q.ax, vy = q.by - q.ay, wx = p.ax - q.ax, wy = p.ay - q.ay;
  const a = ux * ux + uy * uy || 1e-9, e = vx * vx + vy * vy || 1e-9, b = ux * vx + uy * vy, c = ux * wx + uy * wy, f = vx * wx + vy * wy;
  const across = a * e - b * b;
  // Side by side, the middle of the stretch they share: a pod leaned on along its length is touched there, not at one end.
  let s;
  if (across > 1e-4 * a * e) s = clamp01((b * f - c * e) / across);
  else { const s0 = clamp01(-c / a), s1 = clamp01((b - c) / a); s = (s0 + s1) / 2; }
  const t = clamp01((b * s + f) / e);
  s = clamp01((b * t - c) / a);
  return [p.ax + ux * s, p.ay + uy * s, q.ax + vx * t, q.ay + vy * t];
}

/** The gap between two bars, less than 0 if they overlap. */
export function barGap(p, q) {
  const [px, py, qx, qy] = nearest(p, q);
  return Math.hypot(px - qx, py - qy) - p.r - q.r;
}

/** Close enough that they could touch, with their parts as far out of place as they go. */
const near = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) < podShape(a.spec).reach + podShape(b.spec).reach + 2 * mostGive();

/** Is a part of one pod in amongst the other's: an engine behind its engines, a cockpit between them? */
export function tangled(a, b) {
  if (Math.abs(a.z - b.z) >= CLEAR_HEIGHT || !near(a, b)) return false;
  const within = (p, q) => {
    const { front, back, half } = podShape(q.spec), fx = Math.cos(q.heading), fy = Math.sin(q.heading);
    return podBars(p).some(({ part, ax, ay, bx, by }) => part !== 'coupling' && [[ax - q.x, ay - q.y], [bx - q.x, by - q.y]].some(([dx, dy]) => {
      const ahead = dx * fx + dy * fy, side = dy * fx - dx * fy;
      return ahead < front - IN_AMONGST && ahead > -back + IN_AMONGST && Math.abs(side) < half - IN_AMONGST;
    }));
  };
  return within(a, b) || within(b, a);
}

/** Is one pod over the other, seen from above, however high it is? */
export function podsOverlap(a, b) {
  if (!near(a, b)) return false;
  const theirs = podBars(b);
  return podBars(a).some((p) => theirs.some((q) => barGap(p, q) < 0));
}

/** The coupling only keeps engines out from between the engines. A cockpit there goes through it, or it could never drop back out. */
const passes = (p, q) => p.part === 'coupling' && !q.part.startsWith('engine');

/**
 * Where two pods touch, at the deepest place: null if they don't, otherwise how deep, which way a has to go to
 * get clear (nx, ny along the ground, nz up), where (x, y), and which part on which (parts). A pod in the air is as far above as it has jumped.
 */
export function podContact(a, b) {
  const up = a.z - b.z;
  if (!near(a, b)) return null;
  const theirs = podBars(b);
  let hit = null;
  for (const p of podBars(a)) for (const q of theirs) {
    if (passes(p, q) || passes(q, p)) continue;
    const [px, py, qx, qy] = nearest(p, q);
    let dx = px - qx, dy = py - qy;
    const depth = p.r + q.r - Math.hypot(dx, dy, up);
    if (depth <= (hit?.depth ?? 0)) continue;
    if (Math.hypot(dx, dy, up) < 1e-6) { dx = a.x - b.x || 1e-6; dy = a.y - b.y; }   // middle line on middle line: apart the way the pods' middles are
    const dist = Math.hypot(dx, dy, up);
    hit = { depth, nx: dx / dist, ny: dy / dist, nz: up / dist, x: qx + dx / dist * q.r, y: qy + dy / dist * q.r, parts: `${p.part} ${q.part}`, partA: p.part, partB: q.part };
  }
  return hit;
}
