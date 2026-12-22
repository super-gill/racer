/**
 * The AI's racing line and speed plan, worked out once per track.
 *
 * Racing line: for every route (the main track and each shortcut) a sideways offset per centreline
 * sample. It starts on the centreline and is pulled tight like an elastic band, inside the walls (with
 * room for the pod) and round the rocks, so it cuts across to the inside of each bend and runs out wide
 * on the way in and out. That is a much shallower curve than the centreline, so it can be taken faster.
 *
 * Speed plan: how fast each sample of the line can be taken at a given cornering rate (the spin rate,
 * in rad/s, a driver is willing to hold through a bend: speed = rate / curvature), then worked backwards
 * from each bend at a given braking rate, so the driver knows when to start slowing down.
 *
 * Pure geometry: no pods, no physics state. ai.js steers along the line and throttles to the plan.
 */
import { routes, shortcuts, avoidRocks, trackInfo, roadAt, wallAt, openCourse, pitLane, pitLimiter, faults, ramps } from './track.js';
import { tuning } from './tuning.js';
import { clamp, wrapAngle } from './utils.js';

/** Room kept between the line and a wall: about a pod's half width plus a little. */
const WALL_MARGIN = 5;
/** Room kept between the line and the edge of an open course's marking (rough beyond it, not a wall). */
const COURSE_MARGIN = 4;
/** Room kept between the line and a rock, beyond its radius. */
const ROCK_MARGIN = 5.5;
/** Samples either side of a rock that the line keeps clear of it. */
const ROCK_REACH = 4;
/** Fastest the plan ever asks for (well above any pod's top speed, so straights are "flat out"). */
export const PLAN_TOP_SPEED = 400;

/** Most an AI carries into the pit lane's mouth (units/s). */
export const PIT_ENTRY_SPEED = 55;

let cachedFor = null;
let lines = [];              // per route id: { offset, x, y, curve, dist }
const plans = new Map();     // `${route}:${rate}:${brake}` -> Float64Array of speed limits

/** The racing line for every route of the loaded track, built the first time it is asked for. */
function linesForTrack() {
  if (cachedFor === trackInfo) return lines;
  cachedFor = trackInfo;
  plans.clear();
  lines = routes.map((route) => buildLine(route));
  return lines;
}

/** Racing line of one route. */
export function lineOf(routeId) { return linesForTrack()[routeId]; }

/**
 * The sideways limits of the line at each sample: inside the walls, and on one side of each
 * (non-jumpable) rock. Which side is picked from where the free line already runs past it.
 */
function limitsFor(route, free) {
  const n = route.count;
  // Inside the walls, or on an open course's main track inside the marked course (roadAt).
  const margin = openCourse && route.id === 0 ? COURSE_MARGIN : WALL_MARGIN;
  const edgeLo = new Float64Array(n), edgeHi = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const road = roadAt(route.id, i);
    const mid = (road.lo + road.hi) / 2;
    let lo = road.lo + margin, hi = road.hi - margin;
    // Where an open course's walls close in (the Narrows), keep the full wall margin as well.
    if (margin !== WALL_MARGIN) { lo = Math.max(lo, -wallAt(route, i, -1) + WALL_MARGIN + 1); hi = Math.min(hi, wallAt(route, i, 1) - WALL_MARGIN - 1); }
    edgeLo[i] = Math.min(mid - 1, lo); edgeHi[i] = Math.max(mid + 1, hi);
  }
  const lo = edgeLo.slice(), hi = edgeHi.slice();
  for (const o of avoidRocks) {
    if (o.route !== route.id || o.jumpable) continue;
    const clear = o.radius + ROCK_MARGIN;
    if (o.lateral - o.radius > edgeHi[o.index] + 2 || o.lateral + o.radius < edgeLo[o.index] - 2) continue;   // out on the rough, nowhere near the line
    const passRight = free ? free[o.index] >= o.lateral : o.lateral < (edgeLo[o.index] + edgeHi[o.index]) / 2;
    // If the gap on the chosen side is too tight, take the other side.
    const right = passRight ? (o.lateral + clear <= edgeHi[o.index]) : !(o.lateral - clear >= edgeLo[o.index]);
    for (let k = -ROCK_REACH; k <= ROCK_REACH; k++) {
      let i = o.index + k;
      if (route.closed) i = ((i % n) + n) % n; else if (i < 0 || i >= n) continue;
      if (right) lo[i] = Math.max(lo[i], Math.min(edgeHi[i], o.lateral + clear));
      else hi[i] = Math.min(hi[i], Math.max(edgeLo[i], o.lateral - clear));
    }
  }
  // A fault: the line goes over one of the organisers' ramps on the marked course (the nearest to where
  // it runs anyway), square on for the last stretch before the edge.
  for (const f of faults) {
    if (f.route !== route.id) continue;
    const mid = free ? free[f.index] : (edgeLo[f.index] + edgeHi[f.index]) / 2;
    const choices = ramps.filter((r) => r.fault && r.route === f.route && r.index === f.index && r.centre - r.halfWidth >= edgeLo[f.index] - 6 && r.centre + r.halfWidth <= edgeHi[f.index] + 6);
    if (!choices.length) continue;
    const r = choices.reduce((best, c) => (Math.abs(c.centre - mid) < Math.abs(best.centre - mid) ? c : best));
    for (let k = -20; k <= 3; k++) {
      let i = f.index + k;
      if (route.closed) i = ((i % n) + n) % n; else if (i < 0 || i >= n) continue;
      const m = Math.min(5, r.halfWidth - 1);
      lo[i] = Math.max(lo[i], r.centre - r.halfWidth + m); hi[i] = Math.min(hi[i], r.centre + r.halfWidth - m);
    }
  }
  return { lo, hi };
}

/** Pulls the line tight between its limits (an elastic band), then measures its curvature. */
function buildLine(route) {
  const pts = route.pts, n = route.count, closed = route.closed;
  const offset = new Float64Array(n);
  const relax = (limits, iterations) => {
    for (let it = 0; it < iterations; it++) {
      for (let i = 0; i < n; i++) {
        if (!closed && (i < 2 || i > n - 3)) { offset[i] = 0; continue; }   // shortcut ends meet the main centreline
        const a = pts[closed ? (i - 1 + n) % n : i - 1], b = pts[closed ? (i + 1) % n : i + 1], p = pts[i];
        const oa = offset[closed ? (i - 1 + n) % n : i - 1], ob = offset[closed ? (i + 1) % n : i + 1];
        // Midpoint of the neighbours on the line, measured sideways from this sample.
        const mx = (a.x + a.nx * oa + b.x + b.nx * ob) / 2, my = (a.y + a.ny * oa + b.y + b.ny * ob) / 2;
        const want = (mx - p.x) * p.nx + (my - p.y) * p.ny;
        offset[i] = clamp(offset[i] + (want - offset[i]) * 0.9, limits.lo[i], limits.hi[i]);
      }
    }
  };
  relax(limitsFor(route, null), 600);
  relax(limitsFor(route, offset.slice()), 600);

  const x = new Float64Array(n), y = new Float64Array(n), dist = new Float64Array(n);
  for (let i = 0; i < n; i++) { x[i] = pts[i].x + pts[i].nx * offset[i]; y[i] = pts[i].y + pts[i].ny * offset[i]; }
  for (let i = 1; i < n; i++) dist[i] = dist[i - 1] + Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1]);
  // Curvature (1 / radius) from the turn over a few samples either side, which smooths out sampling noise.
  const raw = new Float64Array(n);
  const W = 3;
  for (let i = 0; i < n; i++) {
    const ia = closed ? (i - W + n) % n : Math.max(0, i - W), ib = closed ? (i + W) % n : Math.min(n - 1, i + W);
    const ja = closed ? (ia + 1) % n : Math.min(n - 1, ia + 1), jb = closed ? (ib - 1 + n) % n : Math.max(0, ib - 1);
    const h1 = Math.atan2(y[ja] - y[ia], x[ja] - x[ia]), h2 = Math.atan2(y[ib] - y[jb], x[ib] - x[jb]);
    let len = 0;
    for (let k = 0, j = ia; k < 2 * W && j !== ib; k++) {
      const jn = closed ? (j + 1) % n : j + 1;
      len += Math.hypot(x[jn] - x[j], y[jn] - y[j]);
      j = jn;
    }
    raw[i] = len > 0 ? wrapAngle(h2 - h1) / len : 0;
  }
  // Heading of the line at each sample.
  const heading = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = closed ? (i - 1 + n) % n : Math.max(0, i - 1), b = closed ? (i + 1) % n : Math.min(n - 1, i + 1);
    heading[i] = Math.atan2(y[b] - y[a], x[b] - x[a]);
  }
  // Each sample takes the tightest curvature near it, so a bend is planned for a little before it starts.
  const curve = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let c = 0;
    for (let k = -2; k <= 2; k++) {
      const j = i + k;
      const jj = closed ? ((j % n) + n) % n : clamp(j, 0, n - 1);
      c = Math.max(c, Math.abs(raw[jj]));
    }
    curve[i] = c;
  }
  return { offset, x, y, heading, turn: raw, curve, dist, closed, n };
}

/**
 * Speed limits along a route for a driver that holds `rate` rad/s through bends and brakes at `brake`
 * units/s². A shortcut's plan ends at the main track's limit where it rejoins. Cached per track.
 */
export function speedPlan(routeId, rate, brake) {
  const key = `${routeId}:${rate.toFixed(3)}:${brake.toFixed(1)}`;
  linesForTrack();
  let plan = plans.get(key);
  if (plan) return plan;
  const line = lines[routeId], n = line.n;
  plan = new Float64Array(n);
  for (let i = 0; i < n; i++) plan[i] = Math.min(PLAN_TOP_SPEED, rate / Math.max(1e-4, line.curve[i]));
  // The pit lane: its speed limit, from a little before the limiter line (the crew stops the pod in its box).
  // Before that, through the lane's mouth, slow enough to follow it as it peels away (at racing speed a pod
  // drifts wide of the narrow lane there and runs into its end wall).
  if (pitLane && routeId === pitLane.id) {
    for (let i = 0; i < pitLimiter[0] - 2; i++) plan[i] = Math.min(plan[i], PIT_ENTRY_SPEED);
    for (let i = Math.max(0, pitLimiter[0] - 2); i <= pitLimiter[1]; i++) plan[i] = Math.min(plan[i], tuning.pitSpeed - 1);
  }
  const step = (i, j) => Math.hypot(line.x[j] - line.x[i], line.y[j] - line.y[i]);
  if (line.closed) {
    // Twice round, so a bend just after the start line is braked for at the end of the lap.
    for (let pass = 0; pass < 2; pass++) {
      for (let i = n - 1; i >= 0; i--) {
        const j = (i + 1) % n;
        plan[i] = Math.min(plan[i], Math.sqrt(plan[j] ** 2 + 2 * brake * step(i, j)));
      }
    }
  } else {
    // A shortcut ends at the main track's limit where it rejoins. A sprint's main track is flat out to
    // the end: nobody brakes for the speed trap, and past the finish the reversers stop them (race.js).
    const s = shortcuts.find((r) => r.id === routeId);
    plan[n - 1] = s ? Math.min(plan[n - 1], speedPlan(0, rate, brake)[s.exit]) : PLAN_TOP_SPEED;
    for (let i = n - 2; i >= 0; i--) plan[i] = Math.min(plan[i], Math.sqrt(plan[i + 1] ** 2 + 2 * brake * step(i, i + 1)));
  }
  plans.set(key, plan);
  return plan;
}

/** Seconds to drive part of a route at its plan (from sample a up to b, a < b on an open route). */
function planTime(routeId, plan, a, b, topSpeed) {
  const line = lines[routeId], n = line.n;
  let t = 0;
  for (let i = a; i !== b; i = line.closed ? (i + 1) % n : i + 1) {
    const j = line.closed ? (i + 1) % n : i + 1;
    t += Math.hypot(line.x[j] - line.x[i], line.y[j] - line.y[i]) / Math.min(topSpeed, plan[i], plan[j]);
  }
  return t;
}

/**
 * Is a shortcut quicker than the main track it skips, for a driver with this plan?
 * Compared on time along the two lines at the planned speeds, capped at the pod's top speed.
 */
export function shortcutGain(s, rate, brake, topSpeed) {
  linesForTrack();
  const main = planTime(0, speedPlan(0, rate, brake), s.entry, s.exit, topSpeed);
  const cut = planTime(s.id, speedPlan(s.id, rate, brake), 0, s.count - 1, topSpeed);
  return main - cut;
}
