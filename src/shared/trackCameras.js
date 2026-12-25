/**
 * Where the television cameras stand round a track, for replays (client/tracksideCamera.js). They are worked out from the
 * track's shape, so a new track has them without anyone placing any: each camera covers a stretch of the road it can
 * see all of, and the next one takes over where its view ends.
 *
 * placeBeside instead finds a place by the path of one pod, for a camera lying on the ground.
 *
 * The cameras along the track stand just inside the wall, over the pods' heads: outside it, rock would be in the way.
 */
import { SAMPLE_SPACING } from './config.js';
import { track, routes, obstacles, rockfalls, openCourse, courseLo, courseHi, nearestOnRoute, insideRoute } from './track.js';

const samples = (units) => Math.round(units / SAMPLE_SPACING);
const COMING = samples(260), GOING = samples(110);      // how far off a camera picks pods up, and how far it follows them away
const SHORTEST = samples(70);                             // a stretch shorter than this would be over before you had seen it
const OFF_WALL = 2.5, OFF_COURSE = 5;                     // units inside the wall, and outside the marking of an open course
const HEIGHTS = [6, 8.5, 5, 7.5];
const CLEAR = 2;                                           // units a line of sight keeps off the walls, so a pod on the inside of a bend shows too
const LOOK_STEP = 5;                                       // units between checks along a line of sight

const wrapOn = (route, i) => (route.closed ? ((i % route.count) + route.count) % route.count : Math.max(0, Math.min(route.count - 1, i)));

const tallRocks = (route) => [...obstacles, ...rockfalls].filter((r) => r.route === route.id && r.height > 4);

/** Can a camera see a point p, or does a wall or a rock stand between? Both are { x, y, index }, index being the sample they are by. */
function sees(route, cam, p, rocks, clear = CLEAR) {
  const dx = p.x - cam.x, dy = p.y - cam.y, far = Math.hypot(dx, dy);
  const from = cam.index, ahead = p.index - from;
  for (let d = LOOK_STEP; d < far; d += LOOK_STEP) {
    const u = d / far, q = nearestOnRoute(route, cam.x + dx * u, cam.y + dy * u, wrapOn(route, Math.round(from + ahead * u)), 14);
    if (!insideRoute(route, q, clear)) return false;
  }
  for (const r of rocks) {
    const u = Math.max(0, Math.min(1, ((r.x - cam.x) * dx + (r.y - cam.y) * dy) / Math.max(1, far * far)));
    if (Math.hypot(cam.x + dx * u - r.x, cam.y + dy * u - r.y) < r.radius + 1) return false;
  }
  return true;
}

/** ...and the middle of the road at a sample? */
function seesRoad(route, cam, j, rocks) {
  const { x, y } = route.pts[wrapOn(route, j)];
  return sees(route, cam, { x, y, index: j }, rocks);
}

function place(route, index, side, height) {
  const i = wrapOn(route, index), p = route.pts[i];
  const wall = (side > 0 ? route.edgeP[i] : route.edgeN[i]) - OFF_WALL;
  const out = openCourse && route === track ? Math.min(wall, (side > 0 ? courseHi[i] : -courseLo[i]) + OFF_COURSE) : wall;
  return { route: route.id, index, x: p.x + p.nx * side * out, y: p.y + p.ny * side * out, height };
}

/** The cameras of one route, in order: each with the samples [from, to) it covers. */
function alongRoute(route) {
  const rocks = tallRocks(route);
  const cams = [];
  for (let start = 0; start < route.count;) {
    const left = route.count - start - (route.closed ? 0 : 2);      // short of the very end of an open road
    let best = null;
    // As far on as a camera can stand and still see back to the start of its stretch, on the side that then sees furthest.
    for (const side of cams.length % 2 ? [1, -1] : [-1, 1]) {
      for (let on = Math.min(COMING, left); on >= Math.min(SHORTEST / 2, left); on -= 3) {
        const cam = place(route, start + Math.floor(on), side, HEIGHTS[cams.length % HEIGHTS.length]);
        if (rocks.some((r) => Math.hypot(r.x - cam.x, r.y - cam.y) < r.radius + 3)) continue;
        let clear = true;
        for (let j = start; clear && j < cam.index; j += 4) clear = seesRoad(route, cam, j, rocks);
        if (!clear) continue;
        let to = cam.index;
        while (to < cam.index + GOING && to < route.count && seesRoad(route, cam, to + 1, rocks)) to++;
        if (!best || to > best.to) best = { ...cam, from: start, to };
        break;
      }
    }
    // Nowhere sees it all (a tight twist): one at the start of the stretch, looking on down the road.
    best ??= { ...place(route, start, 1, HEIGHTS[0]), from: start, to: start };
    best.to = Math.min(route.count, Math.max(best.to, start + SHORTEST));
    if (route.count - best.to < SHORTEST / 2) best.to = route.count;
    cams.push(best);
    start = best.to;
  }
  return cams;
}

/** The loaded track's cameras: a list for each route, by route id. */
export const placeCameras = () => routes.map(alongRoute);

/** The camera covering a sample of a route. */
export const cameraFor = (cameras, route, index) => cameras[route].find((c) => index >= c.from && index < c.to) ?? cameras[route][0];

/* ---------- By a pod's path ---------- */

const NEAREST = 8;                                         // units off a pod's path: any closer and it would run the camera over
const LOOK_AHEAD = 5, LOOK_EVERY = 0.15;                   // seconds of the path to look along for a place, and between looks
const LYING_CLEAR = 0.5;                                   // CLEAR, for a camera on the ground between the pod and the wall

const routeOf = (pod) => routes[pod.route];
/** Which sample of a route a pod is by, counted on past the start line so that two of them can be compared. */
function indexNear(route, pod, near) {
  const i = pod.route ? pod.routeIndex : pod.trackIndex;
  return route.closed ? near + ((i - near + route.count * 1.5) % route.count) - route.count / 2 : i;
}

/** Can a camera from placeBeside still see the pod? */
export function stillSees(cam, pod) {
  const route = routeOf(pod);
  return route.id === cam.route && sees(route, cam, { x: pod.x, y: pod.y, index: Math.round(indexNear(route, pod, cam.index)) }, tallRocks(route), LYING_CLEAR);
}

/**
 * A place by the path a pod is about to take, from where it can be seen coming all the way: { route, x, y, index, side }.
 * later(seconds): the pod as it will be then. beside: units off its path; ahead: how far down the road, if it can be seen
 * from there; side: 1 or -1, the side to try first.
 */
export function placeBeside(pod, later, beside, ahead, side) {
  const route = routeOf(pod), here = pod.route ? pod.routeIndex : pod.trackIndex;
  let best = null;
  for (let t = LOOK_EVERY; t <= LOOK_AHEAD; t += LOOK_EVERY) {
    const then = later(t), speed = Math.hypot(then.vx, then.vy);
    if (then.route !== pod.route || speed < 5) break;
    for (const off of [side, -side, side / 2, -side / 2].map((s) => s * beside)) {
      if (Math.abs(off) < NEAREST) continue;
      const cam = { route: route.id, x: then.x - then.vy / speed * off, y: then.y + then.vx / speed * off, index: Math.round(indexNear(route, then, here)), side: Math.sign(off) };
      if (!insideRoute(route, nearestOnRoute(route, cam.x, cam.y, wrapOn(route, cam.index)), 2) || !stillSees(cam, pod) || !stillSees(cam, then)) continue;
      best = cam;
      break;
    }
    if (Math.hypot(then.x - pod.x, then.y - pod.y) >= ahead) break;
  }
  // Nowhere to be found (stopped, wrecked, or in a narrow place): by the wall, as far down the road as it can be seen from.
  for (let on = samples(ahead); !best; on = Math.floor(on / 2)) {
    const cam = { ...place(route, here + on, side, 0), side };
    if (!on || stillSees(cam, pod)) best = cam;
  }
  return best;
}
