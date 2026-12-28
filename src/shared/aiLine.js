/**
 * The AI's racing line and speed plan, worked out once per track.
 *
 * Racing line: for every route (the main track and each shortcut) a sideways offset per centreline
 * sample. It is bent as gently as the road allows, like a springy strip of wood laid between the walls
 * (with room for the pod) and round the rocks, so it runs in wide, touches the inside of each bend and runs
 * out wide again. Turning costs speed here, the more the sharper (the pod slides, and grip takes the slide
 * off its speed), so the gentlest line is quicker than the shortest one.
 *
 * Speed plan: how fast each sample of the line can be taken at a given cornering rate (the spin rate,
 * in rad/s, a driver is willing to hold through a bend: speed = rate / curvature), then worked backwards
 * from each bend at a given braking rate, so the driver knows when to start slowing down.
 *
 * Pure geometry: no pods, no physics state. ai.js steers along the line and throttles to the plan.
 */
import { routes, shortcuts, avoidRocks, trackInfo, roadAt, wallAt, openCourse, pitLane, pitLimiter, faults, ramps, nearestOnRoute, indexDelta } from './track.js';
import { SAMPLE_SPACING } from './config.js';
import { tuning } from './tuning.js';
import { clamp, wrapAngle } from './utils.js';

/** Room kept between the line and a wall: about a pod's half width plus a little. */
const WALL_MARGIN = 5;
/** Room kept between the line and the edge of an open course's marking (rough beyond it, not a wall). */
const COURSE_MARGIN = 4;
/** Room kept between the line and a rock, beyond its radius. */
const ROCK_MARGIN = 7;
/** Samples either side of a rock that the line keeps clear of it. */
const ROCK_REACH = 4;
/** Seconds after it comes down before a pod is turning as it should. */
const LAND_TIME = 0.55;
/** Room a pod in the air off a ramp needs to a wall where it comes down. */
const LANDING = 4;
/** Speed fast enough to clear ramp rubble, with some to spare: the AI steers round it when it is slower than this... */
export const SAFE_JUMP_SPEED = 64;
/** ...and is up to this on the way to it. */
export const JUMP_SPEED = SAFE_JUMP_SPEED + 6;
/** Fastest the plan ever asks for (well above any pod's top speed, so straights are "flat out"). */
export const PLAN_TOP_SPEED = 400;

/** Most an AI carries into the pit lane's mouth (units/s). */
export const PIT_ENTRY_SPEED = 55;

let cachedFor = null;
let lines = [];              // per route id: { offset, x, y, curve, dist }
const plans = new Map();     // line -> `${rate}:${brake}` -> Float64Array of speed limits

/** The racing line for every route of the loaded track, built the first time it is asked for. */
function linesForTrack() {
  if (cachedFor === trackInfo) return lines;
  cachedFor = trackInfo;
  plans.clear();
  lines = [];
  for (const route of routes) {                                    // the main track first: the shortcuts leave from its line
    const s = shortcuts.find((r) => r.id === route.id);
    lines.push(s && !s.pit ? buildCut(route, s) : buildLine(route));
  }
  return lines;
}

/** Racing line of one route. A shortcut's has the way in and out as well, as `whole`. */
export function lineOf(routeId) { return linesForTrack()[routeId]; }

/**
 * The line a driver is on at a step of the way, and where along it: { line, i }. takes(shortcut) says which shortcuts it
 * takes: coming up to one of those, or just out of it, it is on that one's line and not the main track's.
 */
export function wayOn({ route, index }, takes) {
  linesForTrack();
  if (route !== 0) return lines[route].whole ? { line: lines[route].whole, i: LEAD + index } : { line: lines[route], i: index };
  for (const s of shortcuts) {
    const { whole } = lines[s.id];
    if (!whole) continue;
    const to = indexDelta(index, s.entry), past = indexDelta(s.exit, index);
    if (to > 0 && to <= LEAD && takes(s)) return { line: whole, i: LEAD - to };
    if (past > 0 && past <= LEAD && takes(s)) return { line: whole, i: LEAD + s.count - 1 + past };
  }
  return { line: lines[0], i: index };
}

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

/** How much the line's length counts against its bends (per sample): a touch, so it doesn't swing wide for nothing. */
const SHORTER = 0.002;
/** The line is worked out over every so many samples, then finer, so a long sweep settles as quickly as a kink. */
const GAPS = [16, 8, 4, 2, 1];
/** Times round the line at each spacing, and how far past its best place each point goes each time (it settles sooner). */
const ROUNDS = 150, OVERSHOOT = 1.3;

/** Samples of the main track before and after a shortcut that its line takes in, to line up on it and to get back across. */
const LEAD = 45;
/** Samples either side of the point where a shortcut and the main track part that its line keeps clear of it. */
const NOSE = 3;

/** Bends the line as gently as its limits allow (see the top of the file), from the offsets it is given.
 * straight: how much a bend counts at each sample. An open one is held at its first point, and at its last unless `loose`. */
function bend({ pts, count: n, closed }, limits, offset, straight, loose = false) {
  for (const gap of GAPS) {
    const m = Math.floor(n / gap);
    if (m < 8) continue;
    const at = Array.from({ length: m }, (_, j) => (closed ? Math.round(j * n / m) % n : Math.round(j * (n - 1) / (m - 1))));
    // Each point keeps inside the limits of every sample it stands for.
    const lo = new Float64Array(m), hi = new Float64Array(m);
    for (let j = 0; j < m; j++) {
      const i = at[j], prev = j > 0 ? at[j - 1] : closed ? at[m - 1] - n : i, next = j + 1 < m ? at[j + 1] : closed ? n : i;
      let l = -Infinity, h = Infinity;
      for (let k = Math.ceil((prev + i) / 2); k <= Math.floor((next + i) / 2); k++) {
        const kk = ((k % n) + n) % n;
        l = Math.max(l, limits.lo[kk]); h = Math.min(h, limits.hi[kk]);
      }
      if (l > h) l = h = clamp((l + h) / 2, limits.lo[i], limits.hi[i]);
      lo[j] = l; hi[j] = h;
    }
    const o = Float64Array.from(at, (i) => offset[i]);
    const stiff = Float64Array.from({ length: m + 4 }, (_, c) => straight[at[closed ? (c - 2 + m) % m : clamp(c - 2, 0, m - 1)]]);
    // The points, with two more past each end: round the lap, or straight on.
    const X = new Float64Array(m + 4), Y = new Float64Array(m + 4);
    const place = (j) => { const p = pts[at[j]]; X[j + 2] = p.x + p.nx * o[j]; Y[j + 2] = p.y + p.ny * o[j]; };
    const pad = () => {
      for (let k = 1; k <= 2; k++) {
        const a = 2 - k, b = m + 1 + k;
        if (closed) { X[a] = X[m + 2 - k]; Y[a] = Y[m + 2 - k]; X[b] = X[1 + k]; Y[b] = Y[1 + k]; continue; }
        const p = pts[0], q = pts[n - 1], d = k * gap * SAMPLE_SPACING;
        X[a] = X[2] - p.tx * d; Y[a] = Y[2] - p.ty * d; X[b] = X[m + 1] + q.tx * d; Y[b] = Y[m + 1] + q.ty * d;
      }
    };
    const first = closed ? 0 : 1, last = closed || loose ? m : m - 1;
    for (let j = 0; j < m; j++) place(j);
    const short = SHORTER * gap * gap;                                   // the same balance at every spacing
    for (let round = 0; round < ROUNDS; round++) {
      pad();
      for (let j = first; j < last; j++) {
        const c = j + 2, p = pts[at[j]];
        // Where it bends the line least with its neighbours held still: two either side have a say.
        const mid = 2 * stiff[c] + short, l = stiff[c - 1], r = stiff[c + 1], all = 2 * mid + l + r;
        const wx = (mid * (X[c - 1] + X[c + 1]) + l * (2 * X[c - 1] - X[c - 2]) + r * (2 * X[c + 1] - X[c + 2])) / all;
        const wy = (mid * (Y[c - 1] + Y[c + 1]) + l * (2 * Y[c - 1] - Y[c - 2]) + r * (2 * Y[c + 1] - Y[c + 2])) / all;
        const want = (wx - p.x) * p.nx + (wy - p.y) * p.ny;
        o[j] = clamp(o[j] + (want - o[j]) * OVERSHOOT, lo[j], hi[j]);
        place(j);
      }
    }
    for (let j = 0; j < m; j++) {
      const from = at[j], to = j + 1 < m ? at[j + 1] : closed ? at[0] + n : n, next = j + 1 < m ? o[j + 1] : closed ? o[0] : o[j];
      for (let i = from; i < to; i++) if (closed || (i > 0 && (loose || i < n - 1))) offset[i % n] = o[j] + (next - o[j]) * (i - from) / Math.max(1, to - from);
    }
  }
}

/**
 * A shortcut's mouths are as wide as the main track they open into: takes the limits out to that road's edges, where
 * it is all one surface, and clear of the point where the two part.
 */
function openMouths(route, s, limits) {
  const main = routes[0], n = route.count;
  const reach = (i, way) => {
    const p = route.pts[i], near = i < n / 2 ? s.entry + i : s.exit - (n - 1 - i);
    const onMain = (d) => {
      const q = nearestOnRoute(main, p.x + p.nx * d, p.y + p.ny * d, near, 12), road = roadAt(0, q.index);
      return q.lateral > road.lo + WALL_MARGIN && q.lateral < road.hi - WALL_MARGIN;
    };
    let d = way > 0 ? limits.hi[i] : limits.lo[i];
    while (Math.abs(d) < 80 && onMain(d + way)) d += way;
    return d;
  };
  const hi = Float64Array.from({ length: n }, (_, i) => reach(i, 1)), lo = Float64Array.from({ length: n }, (_, i) => reach(i, -1));
  for (let i = 0; i < n; i++) {
    const from = Math.max(0, i - NOSE), to = Math.min(n, i + NOSE + 1);
    limits.hi[i] = Math.max(limits.hi[i], Math.min(...hi.subarray(from, to)));
    limits.lo[i] = Math.min(limits.lo[i], Math.max(...lo.subarray(from, to)));
  }
  return limits;
}

/** How much more a bend counts in the air off a ramp, where nobody can steer, and the speed a flight is reckoned at (units/s). */
const IN_THE_AIR = 40, FLYING = 105;
/** How far a pod flies off a ramp it takes at this speed (updateHeight in physics.js). */
const flight = (ramp, speed) => 2 * speed * speed * tuning.jumpLaunch * ramp.launch / tuning.gravity;
/** The fastest a ramp can be taken with this much road ahead of it: time to come down, and to find its feet again after. */
const jumpSpeed = (ramp, room) => { const a = flight(ramp, 1); return (Math.sqrt(LAND_TIME ** 2 + 4 * a * room) - LAND_TIME) / (2 * a); };
/** The ramps a line goes over on a route. */
const rampsOn = (route, offset) => ramps.filter((r) => r.route === route.id && Math.abs(offset[r.index] - r.centre) < r.halfWidth);

/** How much a bend counts at each sample of a route, for a line that goes over these ramps. */
function straightness(route, over) {
  const out = new Float64Array(route.count).fill(1);
  for (const r of over) {
    for (let k = -2; k <= flight(r, FLYING) / SAMPLE_SPACING; k++) {
      const i = r.index + k;
      if (route.closed) out[((i % route.count) + route.count) % route.count] = IN_THE_AIR; else if (i >= 0 && i < route.count) out[i] = IN_THE_AIR;
    }
  }
  return out;
}

/**
 * The fastest each ramp on a line can be taken and still come down on the road, by sample of the line ({ top, launch }): a pod in the
 * air goes straight on, wherever the road goes. roads: each sample's edges. at: where a ramp is along the line.
 */
function jumpLimits(line, { pts }, roads, over, at) {
  const out = new Map();
  for (const r of over) {
    const i0 = at(r), dx = Math.cos(line.heading[i0]), dy = Math.sin(line.heading[i0]);
    let room = 0;
    for (let k = 1; k < 80; k++) {
      const i = line.closed ? (i0 + k) % line.n : i0 + k;
      if (i >= line.n) { room = Infinity; break; }
      const p = pts[i], across = dx * p.nx + dy * p.ny, along = dx * p.tx + dy * p.ty;
      if (along <= 0.2) break;
      // Where straight on crosses this sample's line across the road.
      const far = ((p.x - line.x[i0]) * p.tx + (p.y - line.y[i0]) * p.ty) / along;
      const lateral = (line.x[i0] - p.x) * p.nx + (line.y[i0] - p.y) * p.ny + across * far;
      if (lateral < roads[i].lo + LANDING || lateral > roads[i].hi - LANDING) break;
      room = far;
    }
    out.set(i0, { top: clamp(jumpSpeed(r, room), JUMP_SPEED, PLAN_TOP_SPEED), launch: r.launch });
  }
  return out;
}

/** The racing line of the main track or the pit lane. The pit lane's is held to the middle at both ends (the AI lines up on the middle of the road for it, ai.js). */
function buildLine(route) {
  const offset = new Float64Array(route.count);
  // Once to see which side of each rock it wants to pass, and again round them.
  for (const free of [null, offset]) bend(route, limitsFor(route, free?.slice()), offset, straightness(route, free ? rampsOn(route, free) : []), route.id === 0);
  const line = measure(route, offset), roads = route.pts.map((_, i) => roadAt(route.id, i));
  return { ...line, jumps: jumpLimits(line, route, roads, rampsOn(route, offset), (r) => r.index) };
}

/**
 * A shortcut's line: across the main track to line up on it, through it, and back over to the main track's line. It is
 * worked out as one, or a driver on the far side of the road for the bend ahead couldn't get over in time.
 */
function buildCut(route, s) {
  const main = routes[0], at = (i) => ((i % main.count) + main.count) % main.count;
  const before = Array.from({ length: LEAD }, (_, k) => at(s.entry - LEAD + k)), after = Array.from({ length: LEAD }, (_, k) => at(s.exit + 1 + k));
  const pick = (list, own) => [...before.map((i) => list[i]), ...own, ...after.map((i) => list[i])];
  const path = { pts: pick(main.pts, route.pts), count: route.count + 2 * LEAD, closed: false };
  const mainLine = lines[0].offset, around = limitsFor(main, mainLine);
  const offset = Float64Array.from(pick(mainLine, new Float64Array(route.count)));
  for (const round of [0, 1]) {
    const own = openMouths(route, s, limitsFor(route, round ? offset.slice(LEAD, LEAD + route.count) : null));
    const over = round ? rampsOn(route, offset.subarray(LEAD)) : [];
    bend(path, { lo: pick(around.lo, own.lo), hi: pick(around.hi, own.hi) }, offset, pick(new Float64Array(main.count).fill(1), straightness(route, over)));
  }
  const line = measure(path, offset), roads = pick(main.pts.map((_, i) => roadAt(0, i)), route.pts.map((_, i) => roadAt(route.id, i)));
  const whole = { ...line, jumps: jumpLimits(line, path, roads, rampsOn(route, offset.subarray(LEAD)), (r) => LEAD + r.index) }, part = (list) => list.subarray(LEAD, LEAD + route.count);
  return { ...measure(route, part(offset)), whole };
}

/** Where a line goes from its offsets, and how sharply it bends. */
function measure({ pts, count: n, closed }, offset) {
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
 * Speed limits along a line for a driver that holds `rate` rad/s through bends and brakes at `brake`
 * units/s². A shortcut's ends at the main track's limit where it is back on that line. Kept until the track changes.
 */
export function speedPlan(line, rate, brake) {
  const key = `${rate.toFixed(3)}:${brake.toFixed(1)}`;
  if (!plans.has(line)) plans.set(line, new Map());
  const known = plans.get(line).get(key);
  if (known) return known;
  const n = line.n, plan = new Float64Array(n);
  for (let i = 0; i < n; i++) plan[i] = Math.min(PLAN_TOP_SPEED, rate / Math.max(1e-4, line.curve[i]));
  // Off a ramp nothing slows a pod down until it lands, so it brakes for what is there before it takes off.
  const slowing = new Float64Array(n).fill(brake);
  for (const [at, ramp] of line.jumps ?? []) {
    plan[at] = Math.min(plan[at], ramp.top);
    for (let k = 0; k * SAMPLE_SPACING < flight(ramp, Math.min(ramp.top, FLYING)); k++) if (line.closed || at + k < n) slowing[(at + k) % n] = 0;
  }
  // The pit lane: its speed limit, from a little before the limiter line (the crew stops the pod in its box).
  // Before that, through the lane's mouth, slow enough to follow it as it peels away (at racing speed a pod
  // drifts wide of the narrow lane there and runs into its end wall).
  if (pitLane && line === lines[pitLane.id]) {
    for (let i = 0; i < pitLimiter[0] - 2; i++) plan[i] = Math.min(plan[i], PIT_ENTRY_SPEED);
    for (let i = Math.max(0, pitLimiter[0] - 2); i <= pitLimiter[1]; i++) plan[i] = Math.min(plan[i], tuning.pitSpeed - 1);
  }
  const step = (i, j) => Math.hypot(line.x[j] - line.x[i], line.y[j] - line.y[i]);
  if (line.closed) {
    // Twice round, so a bend just after the start line is braked for at the end of the lap.
    for (let pass = 0; pass < 2; pass++) {
      for (let i = n - 1; i >= 0; i--) {
        const j = (i + 1) % n;
        plan[i] = Math.min(plan[i], Math.sqrt(plan[j] ** 2 + 2 * slowing[i] * step(i, j)));
      }
    }
  } else {
    // A shortcut ends at the main track's limit where it rejoins. A sprint's main track is flat out to
    // the end: nobody brakes for the speed trap, and past the finish the reversers stop them (race.js).
    const s = shortcuts.find((r) => lines[r.id] === line || lines[r.id].whole === line), exit = s && (s.exit + (lines[s.id].whole ? LEAD : 0)) % lines[0].n;
    plan[n - 1] = s ? Math.min(plan[n - 1], speedPlan(lines[0], rate, brake)[exit]) : PLAN_TOP_SPEED;
    for (let i = n - 2; i >= 0; i--) plan[i] = Math.min(plan[i], Math.sqrt(plan[i + 1] ** 2 + 2 * slowing[i] * step(i, i + 1)));
  }
  plans.get(line).set(key, plan);
  return plan;
}

/** Seconds from sample a to b of a line, no faster than its plan. The sharper a bend the more speed it costs, as in the physics: the pod slides through it, and grip takes the slide off its speed. */
function travelTime(line, plan, a, b, topSpeed) {
  const pull = 2 * tuning.engineThrust / 1.2;       // flat out from rest, with a fair load of fuel
  let t = 0, v = topSpeed;
  for (let i = a; i !== b;) {
    const j = line.closed ? (i + 1) % line.n : i + 1, d = Math.hypot(line.x[j] - line.x[i], line.y[j] - line.y[i]);
    const gain = pull * (1 - (v / topSpeed) ** 2) - v ** 3 * line.turn[i] ** 2 / tuning.lateralGrip;
    v = Math.max(20, Math.min(plan[j], Math.sqrt(Math.max(0, v * v + 2 * gain * d))));
    t += d / v;
    i = j;
  }
  return t;
}

/**
 * Seconds a shortcut saves over the main track it skips, for a driver with this plan, from lining up on it to being back on
 * the main track's line. topSpeed: the pod's on a straight.
 */
export function shortcutGain(s, rate, brake, topSpeed) {
  const main = linesForTrack()[0], cut = lines[s.id].whole, at = (i) => ((i % main.n) + main.n) % main.n;
  return travelTime(main, speedPlan(main, rate, brake), at(s.entry - LEAD), at(s.exit + LEAD), topSpeed) - travelTime(cut, speedPlan(cut, rate, brake), 0, cut.n - 1, topSpeed);
}
