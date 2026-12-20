/**
 * Track data. The main track is a closed centreline sampled every few units. Each sample stores its
 * position, direction (tangent), right-hand normal and distance from the start. Shortcuts are open
 * centrelines of their own that leave the main track and rejoin it further round. Each centreline
 * with its width is a "route": routes[0] is the main track, routes[1] onwards the shortcuts.
 * The driveable area is every route's corridor put together, so walls only stand where no route is.
 *
 * Lap progress is always counted along the main track: a pod on a shortcut is given the main track
 * position it has reached in proportion to how far along the shortcut it is (see mainIndexFor).
 *
 * Physics, AI, lap counting and the client's meshes all read from these structures.
 * Sim coordinates are (x, y) on the ground plane; y maps to world z in the renderer.
 *
 * Several tracks are defined in tracks.js; loadTrack(id) builds one and swaps it in. Everything below
 * is exported as a live binding, so other modules always see the loaded track. Load a track before
 * setting up a race on it (race.js does this).
 */
import * as THREE from 'three';
import { LAPS, SAMPLE_SPACING } from './config.js';
import { DEFAULT_TRACK, trackDef } from './tracks.js';

/** Fills in direction, normal, angle and distance for a list of centreline points. */
function frame(pts, closed) {
  const n = pts.length;
  let dist = 0;
  for (let i = 0; i < n; i++) {
    const prev = pts[closed ? (i - 1 + n) % n : Math.max(0, i - 1)];
    const next = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    let tx = next.x - prev.x, ty = next.y - prev.y;
    const len = Math.hypot(tx, ty);
    tx /= len; ty /= len;
    Object.assign(pts[i], { tx, ty, nx: -ty, ny: tx, angle: Math.atan2(ty, tx), dist });
    if (closed || i < n - 1) dist += Math.hypot(next.x - pts[i].x, next.y - pts[i].y);
  }
  return dist;
}

function buildMainTrack(def) {
  const closed = !def.open;
  const curve = new THREE.CatmullRomCurve3(
    def.controlPoints.map(([x, z]) => new THREE.Vector3(x, 0, z)), closed, 'centripetal');
  const count = Math.round(curve.getLength() / SAMPLE_SPACING);
  const raw = curve.getSpacedPoints(count);
  if (closed) raw.pop();                       // closed curve: last point repeats the first
  const pts = raw.map((p) => ({ x: p.x, y: p.z }));
  const length = frame(pts, closed);
  return { id: 0, name: 'Main', pts, count: pts.length, length, closed, halfWidth: def.halfWidth };
}

/** The loaded track's definition (tracks.js), its main track route, and the main track's sample count. */
export let trackInfo, track, N;
/** Shortcut routes, and every route (routes[0] is the main track). */
export let shortcuts, routes;
/** Jump ramps and rocks on the loaded track (see buildRamps and buildObstacles). */
export let ramps, obstacles;
/** Per main track sample: engine heat multiplier (hot zones), and whether it is salt crust. */
export let heatAt, crustAt;
/**
 * Crossroads, where the main track crosses itself (the stadium tracks). a, b: the main track sample on
 * each branch. x, y: where the centrelines cross. sin: sine of the angle between them. span: how many
 * samples either side of a or b the open square of the crossroads reaches.
 */
export let crossings;
/**
 * The race distance. A circuit: the line is at sample 0 and a lap is the whole loop, laps times over.
 * A sprint (an open, point-to-point track): one run from the start line (startIndex) to the finish line
 * (finishIndex), with the grid behind the start and a run-off past the finish to stop in.
 * lapSamples: samples from the line round to the line again, or from start to finish.
 */
export let startIndex, finishIndex, lapSamples, raceLaps;

/** A main track sample. On a circuit it wraps round the loop; on a sprint it stops at either end. */
export const wrapIndex = (i) => (track.closed ? ((i % N) + N) % N : Math.max(0, Math.min(N - 1, i)));
/** Signed number of samples from a to b, taking the short way round the loop (straight along a sprint). */
export function indexDelta(a, b) {
  let d = b - a;
  if (!track.closed) return d;
  if (d > N / 2) d -= N;
  if (d < -N / 2) d += N;
  return d;
}

/**
 * A shortcut: an open centreline from a main track sample, through its control points, to a main
 * track sample further on. Both ends sit on the main centreline, so its corridor opens out of the main one.
 */
function buildShortcut(def, id) {
  const entry = wrapIndex(Math.round(def.from * N));
  const exit = wrapIndex(Math.round(def.to * N));
  const a = track.pts[entry], b = track.pts[exit];
  // Extra points just inside each end keep the shortcut lined up with the main track where it joins.
  const lead = 45;
  const points = [
    [a.x, a.y], [a.x + a.tx * lead, a.y + a.ty * lead], ...def.via,
    [b.x - b.tx * lead, b.y - b.ty * lead], [b.x, b.y],
  ];
  const curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  const count = Math.round(curve.getLength() / SAMPLE_SPACING) + 1;
  const pts = curve.getSpacedPoints(count - 1).map((p) => ({ x: p.x, y: p.z }));
  const length = frame(pts, false);
  return { id, name: def.name, pts, count, length, closed: false, halfWidth: def.halfWidth, covered: !!def.covered, crust: !!def.crust, entry, exit, span: indexDelta(entry, exit) };
}


/** Main track sample that a sample on a route counts as, for lap progress. */
export function mainIndexFor(route, index) {
  if (route.closed) return index;
  return wrapIndex(route.entry + Math.round((index / (route.count - 1)) * route.span));
}

/**
 * Nearest centreline sample on a route, searching only near a hint so we never jump to another part
 * of the track. lateral: offset to the right of the centreline. along: how far past the sample the
 * point is, in the direction of travel (used to tell when a point is beyond the end of a shortcut).
 */
export function nearestOnRoute(route, x, y, hint, window = 30) {
  let best = hint, bestD = Infinity;
  const lo = route.closed ? hint - window : Math.max(0, hint - window);
  const hi = route.closed ? hint + window : Math.min(route.count - 1, hint + window);
  for (let k = lo; k <= hi; k++) {
    const i = route.closed ? ((k % route.count) + route.count) % route.count : k;
    const p = route.pts[i];
    const d = (x - p.x) ** 2 + (y - p.y) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  }
  const p = route.pts[best];
  return { index: best, lateral: (x - p.x) * p.nx + (y - p.y) * p.ny, along: (x - p.x) * p.tx + (y - p.y) * p.ty };
}

/**
 * Is a point on the road of the other branch at a crossroads? index: the main track sample the point
 * is beside. Only branches that cross within a few samples of it count. reach: how far along the
 * other branch from the crossing point still counts (defaults to the open square of the crossroads,
 * which is all the physics lets a pod into; scenery asks about the whole road either side).
 * margin: how far inside that road's edges the point has to be.
 */
export function onCrossingRoad(x, y, index, margin = 0, reach = null) {
  for (const c of crossings) {
    for (const [mine, other] of [[c.a, c.b], [c.b, c.a]]) {
      const span = reach ?? c.span;
      if (Math.abs(indexDelta(mine, index)) > c.span + 25) continue;
      const q = nearestOnRoute(track, x, y, other, span + 2);
      if (Math.abs(indexDelta(other, q.index)) <= span && Math.abs(q.lateral) <= track.halfWidth - margin) return true;
    }
  }
  return false;
}

/** How far through the whole race a pod is, 0 at the start line to 1 at the finish. */
export const raceFraction = (pod) => Math.max(0, Math.min(1, pod.progress / (raceLaps * lapSamples)));

/** Nearest main track sample, searching only near a hint. */
export const nearestOnTrack = (x, y, hint, window = 30) => nearestOnRoute(track, x, y, hint, window);

/** Is a nearest-sample result inside the route's corridor, with margin to spare from its walls? */
export function insideRoute(route, q, margin = 0) {
  if (Math.abs(q.lateral) > route.halfWidth - margin) return false;
  if (route.closed) return true;
  return !(q.index === 0 && q.along < 0) && !(q.index === route.count - 1 && q.along > 0);
}

/** Shortcuts whose mouths are near a main track sample (a little before the entry to a little past the exit). */
export function shortcutsNear(mainIndex, slack = 15) {
  return shortcuts.filter((s) => indexDelta(s.entry - slack, mainIndex) >= 0 && indexDelta(mainIndex, s.exit + slack) >= 0);
}

/**
 * Works out which route a pod is on and where along it, from its position. A pod moves onto a
 * shortcut once it is inside the shortcut's corridor and out of the main one, and back again the
 * same way. Updates pod.route and pod.routeIndex and returns the main track sample for lap progress.
 */
export function locate(pod) {
  if (pod.route > 0) {
    const s = routes[pod.route];
    const q = nearestOnRoute(s, pod.x, pod.y, pod.routeIndex, 15);
    if (!insideRoute(s, q)) {
      const m = nearestOnTrack(pod.x, pod.y, mainIndexFor(s, q.index), 40);
      if (insideRoute(track, m)) { pod.route = 0; pod.routeIndex = m.index; return m.index; }
    }
    pod.routeIndex = q.index;
    return mainIndexFor(s, q.index);
  }
  const m = nearestOnTrack(pod.x, pod.y, pod.trackIndex);
  if (!insideRoute(track, m)) {
    for (const s of shortcutsNear(m.index)) {
      const q = nearestOnRoute(s, pod.x, pod.y, 0, s.count);
      if (insideRoute(s, q)) { pod.route = s.id; pod.routeIndex = q.index; return mainIndexFor(s, q.index); }
    }
  }
  pod.route = 0;
  pod.routeIndex = m.index;
  return m.index;
}

/**
 * Where to put a pod back on a route: its own sample, unless that is in the rubble past a ramp,
 * in which case just beyond the rubble, so it doesn't restart among the rocks.
 */
export function respawnIndex(routeId, index) {
  const route = routes[routeId];
  for (const r of ramps) {
    if (r.route !== routeId || !r.rubble) continue;
    const past = route.closed ? indexDelta(r.index, index) : index - r.index;
    const end = Math.max(...r.rubble.map(([ahead]) => ahead)) + 3;
    if (past >= -1 && past <= end) return route.closed ? wrapIndex(r.index + end + 1) : Math.min(route.count - 1, r.index + end + 1);
  }
  return index;
}

/** Is a pod over salt crust (kicks up spray)? */
export const onCrust = (pod) => (pod.route > 0 ? routes[pod.route].crust : crustAt[pod.trackIndex]);

/** The centreline sample a pod is at, on whichever route it is on. */
export const routePoint = (pod) => routes[pod.route].pts[pod.routeIndex];

/** Routes whose corridors a pod could be touching: its own, the main track, and any shortcut mouth nearby. */
export function routesNear(pod) {
  const list = [track];
  for (const s of shortcuts) if (s.id === pod.route || shortcutsNear(pod.trackIndex).includes(s)) list.push(s);
  return list;
}

/**
 * The next count centreline samples ahead of a sample on a route, following the main track except
 * where takeShortcut(shortcut) says to turn off into a shortcut. Each entry: { p, route, index }.
 * Used by the AI to look ahead along the way it means to go.
 */
export function pathAhead(routeId, index, count, takeShortcut = () => false) {
  const out = [];
  let r = routes[routeId], i = index;
  for (let k = 0; k < count; k++) {
    if (r.id === 0 && !r.closed) {
      i = Math.min(r.count - 1, i + 1);            // a sprint: the path stops at the barrier
    } else if (r.closed) {
      i = wrapIndex(i + 1);
      const s = shortcuts.find((sc) => sc.entry === i && takeShortcut(sc));
      if (s) { r = s; i = 0; }
    } else if (i + 1 >= r.count) {
      i = wrapIndex(r.exit + 1); r = track;
    } else i++;
    out.push({ p: r.pts[i], route: r.id, index: i });
  }
  return out;
}

/** Nearest sample on any route, and the distance to that route's centreline. Slow, only used while building the world. */
export function nearestGlobal(x, y) {
  let best = 0, bestD = Infinity, bestRoute = track;
  for (const r of routes) {
    for (let i = 0; i < r.count; i++) {
      const p = r.pts[i];
      const d = (x - p.x) ** 2 + (y - p.y) ** 2;
      if (d < bestD) { bestD = d; best = i; bestRoute = r; }
    }
  }
  return { index: best, route: bestRoute, distance: Math.sqrt(bestD) };
}

/**
 * Is a point on the driving surface of any route other than skip? Used while building the world,
 * to leave gaps in the canyon walls where a shortcut opens out of the main track. margin widens
 * the test past the route's walls.
 */
export function onOtherRoute(x, y, skip, margin = 0) {
  for (const r of routes) {
    if (r === skip) continue;
    let best = 0, bestD = Infinity;
    for (let i = 0; i < r.count; i++) {
      const p = r.pts[i];
      const d = (x - p.x) ** 2 + (y - p.y) ** 2;
      if (d < bestD) { bestD = d; best = i; }
    }
    const q = nearestOnRoute(r, x, y, best, 0);
    if (insideRoute(r, q, -margin)) return true;
  }
  return false;
}

/** A point on a route: sample index plus a lateral offset. */
function placeOn(route, index, lateral) {
  const p = route.pts[index];
  return { x: p.x + p.nx * lateral, y: p.y + p.ny * lateral };
}

/**
 * Size of a normal ramp's wedge: how far it runs up to the lip, and how high the lip is (drawn by the client).
 * A big ramp (launch above 1) is longer by its launch and steeper by it again, so its slope still
 * shows the angle it throws you at.
 */
export const RAMP_LENGTH = 9, RAMP_RISE = 2.6;

/**
 * How high a ramp holds a pod up off the ground at a point, for drawing only (the sim's jump starts at
 * the lip). On the wedge it follows the slope up to the lip. Past the lip, for a pod in the air, it
 * fades out over the first stretch of the flight, so the pod doesn't drop from the lip height at launch.
 */
export function rampLift(x, y, airborne) {
  let lift = 0;
  for (const r of ramps) {
    if (Math.abs((x - r.x) * r.nx + (y - r.y) * r.ny) > r.halfWidth) continue;
    const along = (x - r.x) * r.tx + (y - r.y) * r.ty;
    const fade = 45 * r.launch;
    if (along >= -r.length && along <= 0) lift = Math.max(lift, r.rise * (1 + along / r.length));
    else if (airborne && along > 0 && along < fade) lift = Math.max(lift, r.rise * (1 - along / fade));
  }
  return lift;
}

/**
 * Jump ramps. A pod that crosses one going forwards is thrown into the air (physics.js).
 * x, y: centre of the lip. tx, ty: direction of travel. halfWidth: how far it reaches either side.
 * launch: how much harder than normal it throws a pod up. length, rise: size of its wedge.
 */
function buildRamps(defs) {
  return defs.map((def) => {
    const route = routes[def.route];
    const index = Math.min(route.count - 1, Math.round(def.at * (route.count - 1)));
    const p = route.pts[index];
    const launch = def.launch ?? 1;
    return {
      route: route.id, index, x: p.x, y: p.y, tx: p.tx, ty: p.ty, nx: p.nx, ny: p.ny, angle: p.angle, halfWidth: route.halfWidth, rubble: def.rubble,
      launch, length: RAMP_LENGTH * launch, rise: RAMP_RISE * launch * launch,
    };
  });
}

/**
 * Rocks. height: how tall it is, so a pod in the air above that height passes over it.
 * The rock pillars are far taller than any jump; the rubble after a ramp is low.
 * jumpable: rubble meant to be jumped (the AI doesn't steer round it when it is going fast enough).
 */
const rock = (route, index, lateral, radius, extra = {}) => ({
  route: route.id, index, lateral, radius, height: radius * 3, jumpable: false, ...placeOn(route, index, lateral), ...extra,
});

function buildObstacles(def) {
  return [
    ...def.obstacles.map(([frac, lateral, radius]) => rock(track, wrapIndex(Math.round(frac * N)), lateral, radius)),
    ...shortcuts.flatMap((s, i) => (def.shortcuts[i].rocks ?? []).map(([frac, lateral, radius]) =>
      rock(s, Math.round(frac * (s.count - 1)), lateral, radius))),
    // Rubble: low rocks in rows a little past the ramp lip (see ramps in tracks.js).
    ...ramps.filter((r) => r.rubble).flatMap((r) => {
      const route = routes[r.route];
      return r.rubble.flatMap(([ahead, laterals]) => {
        const index = route.closed ? wrapIndex(r.index + ahead) : Math.min(route.count - 1, r.index + ahead);
        return laterals.map((lat) => rock(route, index, lat, 2.2, { height: 1.4, jumpable: true }));
      });
    }),
  ];
}

/**
 * Finds where the main track crosses itself: pairs of centreline segments that intersect, ignoring
 * neighbours (a bend never comes back across itself within 30 samples).
 */
function findCrossings() {
  const pts = track.pts, out = [];
  if (!track.closed) return out;                 // the sprints run straight, they never cross themselves
  for (let i = 0; i < N; i++) {
    const p1 = pts[i], p2 = pts[(i + 1) % N];
    for (let j = i + 30; j < N; j++) {
      if (N - (j - i) < 30) continue;
      const p3 = pts[j], p4 = pts[(j + 1) % N];
      const d = (p2.x - p1.x) * (p4.y - p3.y) - (p2.y - p1.y) * (p4.x - p3.x);
      if (!d) continue;
      const u = ((p3.x - p1.x) * (p4.y - p3.y) - (p3.y - p1.y) * (p4.x - p3.x)) / d;
      const v = ((p3.x - p1.x) * (p2.y - p1.y) - (p3.y - p1.y) * (p2.x - p1.x)) / d;
      if (u < 0 || u >= 1 || v < 0 || v >= 1) continue;
      const sin = Math.max(0.2, Math.abs(p1.tx * p3.ty - p1.ty * p3.tx));
      out.push({
        a: i, b: j, x: p1.x + (p2.x - p1.x) * u, y: p1.y + (p2.y - p1.y) * u, sin,
        span: Math.ceil(track.halfWidth / sin / SAMPLE_SPACING) + 1,
      });
    }
  }
  return out;
}

/** Marks the main track samples inside any of the stretches ([from, to] lap fractions), as value, else empty. */
function zoneMap(zones, value, empty) {
  const out = new Array(N).fill(empty);
  for (const [from, to] of zones) {
    const a = Math.round(from * N), b = Math.round(to * N);
    const len = track.closed ? (((b - a) % N) + N) % N : b - a;   // always forwards round the loop
    for (let k = 0; k < len; k++) out[wrapIndex(a + k)] = value;
  }
  return out;
}

/** Builds a track from tracks.js and makes it the loaded one. Unknown ids load the default track. */
export function loadTrack(id = DEFAULT_TRACK) {
  const def = trackDef(id);
  if (trackInfo === def) return def;
  trackInfo = def;
  track = buildMainTrack(def);
  N = track.count;
  crossings = findCrossings();
  raceLaps = def.laps ?? LAPS;
  startIndex = track.closed ? 0 : Math.round(def.startAt / SAMPLE_SPACING);
  finishIndex = track.closed ? 0 : N - 1 - Math.round(def.runOff / SAMPLE_SPACING);
  lapSamples = track.closed ? N : finishIndex - startIndex;
  shortcuts = def.shortcuts.map((s, i) => buildShortcut(s, i + 1));
  routes = [track, ...shortcuts];
  ramps = buildRamps(def.ramps);
  obstacles = buildObstacles(def);
  heatAt = zoneMap(def.hotZones ?? [], def.heatMult ?? 1, 1);
  crustAt = zoneMap(def.crust ?? [], true, false);
  return def;
}

loadTrack();
