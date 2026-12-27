/**
 * Draws the road makers' range (shared/roadRange.js): takes a body (roadStyles.js), stretches it to size, bends it the way
 * its maker does, and puts the maker's face on it (roadCues.js). Nothing here knows any machine by name. Looks only.
 *
 * What goes in depends on where it is in its life: seats and people as it is sold, a cage and one seat once it is stripped,
 * and for a GT its race bodywork: a blade under the chin, skirts and a wing.
 */
import * as THREE from 'three';
import { RANGE, RANGE_BODIES, SIZES, ROAD_MAKERS } from '../shared/roadRange.js';
import { CHROME, rounded, pilot, lathe, tube } from './podKit.js';
import { Shell, BOTH, PLASTIC, RED, seam, handle, mirrors, glasshouse, person, seat, levers, cage, grid } from './coachwork.js';
import { PROFILES } from './roadStyles.js';
import { CUES, EXTRAS } from './roadCues.js';

const CARBON = 0x1d1f22;
/** Who is in the other seats: [shirt, hair, skin, size]. */
const PEOPLE = [[0x3f6f9a, 0x2a1a10, 0xa8744e, 0.88], [0xd9b44a, 0x5a2a18, 0xd8a47e, 0.88], [0xc8503a, 0x5a2a18, 0xc48a62, 0.68], [0x5a8a5a, 0x1a1410, 0x7a4e34, 0.7]];

/** A model's shells and everything measured from them. */
function build(id, race) {
  const { style, size, maker } = RANGE[id], cue = CUES[maker], [l, t, w] = SIZES[size].scale, p = PROFILES[style];
  const { round = 1, tall = 1, wide = 1, bow } = cue.shape;
  const stretch = (stations, bend, h) => stations.map(([x, y0, y1, w0, w1, r = 0.14, hem = 0.08, crown = 0.03]) => [x * l, y0 * h, y1 * h, w0 * w * wide, w1 * w * wide, Math.min(r * bend, 0.3) * t, hem * t, crown]);
  // A race body sits lower, on the same line. The house comes up from where the body stops, so it is stretched the same.
  const body = new Shell(stretch(p.body, round, t * tall), { bow, swells: (p.swells ?? []).map(([sx, sy, long, high, out, rise]) => [sx * l, sy * t * tall, long * l, high * t * tall, out * w * (race ? 1.6 : 1), rise * (race ? 1.25 : 1)]) }), house = p.house ? new Shell(stretch(p.house, Math.min(round, 1.25), t * tall)) : null;
  const x = (v) => v * l;
  const profile = { ...p, roof: p.roof?.map(x), posts: p.posts.map((post) => post.map(x)), open: p.open?.map(x), doors: p.doors.map((d) => d.map(([a, f]) => [x(a), f])), handles: p.handles.map(x), mirror: x(p.mirror),
    seats: p.seats.map(([a, z, wide]) => [x(a), z * w, wide * w]), floor: p.floor * t, blank: p.blank?.map(x) };
  const belt = house && [[house.x0 + 0.06, 0], [house.x1 - 0.06, 0]].map(([a]) => [a, house.curves[1](a) + 0.02]);
  return { id, race, cue, body, house, profile, belt, extras: RANGE[id].extras ?? [] };
}

/** The height a fraction of the way up a body's side. */
const high = (body, x, f) => { const y0 = body.curves[1](x), y1 = body.curves[2](x); return y0 + (y1 - y0) * f; };

/** Seats, people, a dashboard. */
function inside(kit, { profile, cue, race }, { stripped, accent }) {
  const { seats: [mine, ...others], floor } = profile, bare = race || stripped;
  seat(kit, [mine[0], floor, mine[1]], mine[2], bare ? CARBON : cue.cloth, { tall: bare ? 0.6 : 0.55 });
  if (bare) pilot(kit, [mine[0] - 0.02, floor - 0.12, mine[1]], { suit: accent, helmet: accent });
  else {
    person(kit, [mine[0] - 0.02, floor, mine[1]], { shirt: PEOPLE[0][0], hands: true });
    others.forEach(([x, z, wide], i) => {
      const [shirt, hair, skin, size] = PEOPLE[1 + i % 3], bench = wide > 0.8;
      seat(kit, [x, floor, z], wide, cue.cloth, { tall: bench ? 0.44 : 0.55 });
      if (i < 2) person(kit, [x - 0.04, floor + (bench ? 0.06 : 0), bench ? 0.32 : z], { shirt, hair, skin, size });
    });
  }
  const dash = profile.mirror + 0.08;
  if (profile.roof) kit.put([dash, floor + 0.2, 0], rounded(0.34, 0.2, Math.min(1.3, 2 * Math.abs(mine[1]) + 0.56), 0.05), bare ? CARBON : 0x232427, true);
  levers(kit, [mine[0] + 0.4, floor + 0.3, mine[1]]);
}

/** The top half with no roof: the hole, its edge, a screen you look over. */
function openTop(kit, { body, profile }, { base, stripped }, race) {
  const [x0, x1] = profile.open, edge = 0.4, mid = (x0 + x1) / 2, y = body.top(mid);
  kit.add(body.skin(x0, x1, -edge, edge, 0.008, 24, 20), 0x141210, true);
  const rim = [];
  for (const s of BOTH) for (let i = 0; i <= 10; i++) { const x = s < 0 ? x0 + (x1 - x0) * i / 10 : x1 - (x1 - x0) * i / 10; rim.push(body.point(x, s * edge, 0.012)); }
  tube(kit, [...rim, rim[0]], 0.026, race ? CARBON : 0x3a2a20, true, 7);
  const screen = (u, v) => { const k = v * 2 - 1, p = body.point(x1 + 0.12 - 0.2 * k * k, k * 0.56, 0); return [p[0] - u * 0.24, p[1] + u * (race ? 0.14 : 0.34) * (1 - 0.18 * k * k), p[2] * (1 - 0.1 * u)]; };
  kit.add(grid(6, 24, screen), 0x9fc3c8, 'glass');
  if (!race) for (const u of [0, 1]) tube(kit, Array.from({ length: 13 }, (_, i) => screen(u, i / 12)), 0.016, u ? CHROME : PLASTIC, !u, 7);
  // A hoop behind each head. Two seats, two heads: one of them only until it is stripped.
  for (const [sx, z] of stripped ? [profile.seats[0]] : profile.seats) tube(kit, [[sx - 0.42, y - 0.06, z - 0.2], [sx - 0.44, y + 0.36, z - 0.15], [sx - 0.44, y + 0.43, z], [sx - 0.44, y + 0.36, z + 0.15], [sx - 0.42, y - 0.06, z + 0.2]], 0.03, stripped ? 0xe8e6de : base, !stripped, 8);
}

/** What racing adds to a GT: a blade under the chin, skirts and a wing. Nothing in there needs cooling, so there are no vents. */
function raceKit(kit, { body }, { base, accent }) {
  const { x0, x1 } = body, floor = Math.min(...[0.3, 0.6].map((k) => body.curves[1](x0 + (x1 - x0) * k)));
  const w = body.wide(x1 - 0.3, body.curves[1](x1 - 0.3) + 0.1);
  kit.add(grid(6, 20, (u, v) => { const k = v * 2 - 1; return [x1 - 0.34 + u * (0.34 + body.bow[1] * (1 - k * k) + 0.16), floor + 0.03, k * (w + 0.05 - 0.1 * u)]; }), CARBON, true);
  for (const s of BOTH) {
    const xs = (x0 + x1) / 2 - 0.05, long = (x1 - x0) * 0.5, z = body.wide(xs, body.curves[1](xs) + 0.08);
    kit.put([xs, floor + 0.02, s * (z + 0.02)], rounded(long, 0.07, 0.14, 0.02), CARBON, true);
  }
  // The wing: as wide as the body and a hand above the tail.
  const x = x0 + 0.16, y = body.top(x) + 0.36, half = body.wide(x0 + 0.5, high(body, x0 + 0.5, 0.6)) * 0.96;
  kit.add(grid(8, 2, (u, v) => { const a = u * 2 - 1; return [x + 0.2 * a, y + 0.03 * (1 - a * a) - 0.03 * a, half * (v * 2 - 1)]; }), base, 'gloss');
  kit.put([x, y - 0.012, 0], rounded(0.36, 0.02, half * 2, 0.008).rotateZ(-0.12), CARBON, true);
  for (const s of BOTH) { kit.put([x - 0.02, y - 0.02, s * half], rounded(0.46, 0.2, 0.024), accent, true); kit.put([x + 0.08, y - 0.2, s * half * 0.55], rounded(0.2, 0.42, 0.024).rotateZ(0.2), CARBON, true); }
}

/** The middle of the shoulder a tether pulls on, on the right side. */
const eye = (body) => { const x = body.x1 - 0.42; return body.point(x, body.round(x, high(body, x, 0.5)), 0.07); };

/** The eyes the tethers are shackled to, each on a plate that spreads the pull. */
function towEyes(kit, body, [color, finish]) {
  const [x, y] = eye(body);
  for (const s of BOTH) {
    kit.add(body.panel([[x - 0.17, y - 0.1], [x + 0.13, y - 0.07], [x + 0.13, y + 0.07], [x - 0.17, y + 0.1]], s, 0.03, 8), color, finish);
    const p = body.point(x, body.round(x, y, s)), q = body.point(x, body.round(x, y, s), 0.07);
    kit.rod(p, q, 0.05, CHROME);
    for (const [dx, dy] of [[-0.12, 0.05], [-0.12, -0.05], [0.09, 0.035], [0.09, -0.035]]) kit.put(body.point(x + dx, body.round(x + dx, y + dy, s), 0.034), new THREE.SphereGeometry(0.014, 8, 6), CHROME);
  }
}

/** The lid of the luggage hold, ahead of the glass: the engines are out in front, so that is what the room is for. */
function lid(kit, { body, house, cue, profile }) {
  const x0 = (house ? house.x1 : profile.open[1] + 0.24) + 0.05, x1 = body.x1 - 0.1, wide = 0.19;
  if (x1 - x0 < 0.24) return;
  const round = Math.min(0.12, (x1 - x0) / 3), edge = [];
  for (const [cx, cv, from] of [[x1 - round, wide - 0.05, 0], [x1 - round, 0.05 - wide, -1], [x0 + round, 0.05 - wide, -2], [x0 + round, wide - 0.05, -3]]) {
    for (let i = 0; i <= 5; i++) { const a = (from - i / 5 + 1) * Math.PI / 2; edge.push(body.point(cx + round * Math.cos(a), cv + 0.05 * Math.sin(a), 0.003)); }
  }
  // Every line on the skin, with enough points to follow it.
  const line = [];
  edge.forEach((p, i) => { const q = edge[(i + 1) % edge.length]; line.push(p); if (Math.hypot(p[0] - q[0], p[2] - q[2]) > 0.3) for (const t of [0.25, 0.5, 0.75]) { const x = p[0] + (q[0] - p[0]) * t, z = p[2] + (q[2] - p[2]) * t; line.push([x, body.point(x, vAt(body, x, z), 0.003)[1], z]); } });
  tube(kit, [...line, line[0]], cue.flush ? 0.006 : 0.01, 0x141414, true, 6);
  if (cue.lid === 'flush') return;
  for (const s of BOTH) {
    if (cue.lid === 'straps') {
      kit.add(body.skin(x0 - 0.02, body.x1 - 0.03, s * 0.09, s * 0.115, 0.016, 20, 2), 0x6a4426, true);
      kit.put(body.point(x1 - 0.12, s * 0.1025, 0.026), rounded(0.09, 0.02, 0.1), CHROME);
    } else {
      kit.put(body.point(x1 + 0.01, s * 0.1, 0.014), rounded(0.12, 0.026, 0.05), CHROME);
      kit.put(body.point(x0 + 0.02, s * 0.12, 0.012), rounded(0.07, 0.022, 0.09), CHROME);
    }
  }
}
/** Where round the top of a body a distance from its middle is. */
const vAt = (body, x, z) => { let a = 0, b = 0.4; for (let i = 0; i < 16; i++) { const m = (a + b) / 2; if (Math.abs(body.raw(x, m)[2]) < Math.abs(z)) a = m; else b = m; } return Math.sign(z) * a; };

/** Two runners to stand on when the engines are off. */
function skids(kit, body, [color, finish]) {
  const long = body.x1 - body.x0, a = body.x0 + long * 0.2, b = body.x1 - long * 0.2, y = Math.min(body.curves[1](a), body.curves[1](b)) - 0.13;
  for (const s of BOTH) {
    const z = s * body.curves[3]((a + b) / 2) * 0.72;
    tube(kit, [[a - 0.16, y + 0.05, z], [a, y, z], [(a + b) / 2, y, z], [b, y, z], [b + 0.14, y + 0.03, z], [b + 0.24, y + 0.11, z]], 0.032, color, finish, 8);
    for (const x of [a + 0.1, b - 0.1]) kit.rod([x, y, z], [x, body.curves[1](x) + 0.03, z * 0.86], 0.026, color, finish);
  }
}

const pick = (which, { base, accent }) => (which === 'accent' ? accent : which === 'black' ? 0x17191b : base);

/** One machine's cabin. */
function draw(kit, made, colours) {
  const { cue, body, house, profile, race, extras } = made, { base, accent, stripped } = colours, m = { ...made, colors: colours };
  const low = cue.low && { to: cue.low.to, color: race ? CARBON : cue.low.color ? pick(cue.low.color, colours) : PLASTIC, finish: race ? true : cue.low.finish ?? true };
  body.draw(kit, base, 'gloss', low, 48);
  if (house) {
    // The floor under the glass, so that nobody sees the road through it.
    kit.add(body.skin(house.x0 + 0.08, house.x1 - 0.08, -0.3, 0.3, 0.012, 24, 12), 0x17181a, true);
    const posts = profile.posts;
    glasshouse(kit, house, { color: base, roof: profile.roof, posts, roofColor: pick(cue.roof, colours) });
    if (profile.blank) {
      // Sheet metal where a carrier has windows, and doors at the back.
      const [a, b] = profile.blank;
      for (const s of BOTH) kit.add(house.skin(a, b, s, s * 0.4, 0.014, 20, 14), base, 'gloss');
      kit.add(house.end(-1, house.curves[1](house.x0), house.raw(house.x0, 0.26)[1], -1, 1, 0.016), base, 'gloss');
      for (const s of BOTH) kit.add(house.end(-1, house.curves[1](house.x0) + 0.34, house.raw(house.x0, 0.26)[1] - 0.12, s * 0.16, s * 0.82, 0.022), 0x1c2a30);
      kit.add(house.end(-1, house.curves[1](house.x0), house.raw(house.x0, 0.26)[1], -0.012, 0.012, 0.024), 0x141414, true);
    }
  } else openTop(kit, made, colours, race);
  if (!cue.flush || !race) for (const door of profile.doors) seam(kit, body, door.map(([x, f]) => [x, high(body, x, f)]), cue.flush ? 0.005 : 0.009);
  for (const x of profile.handles) if (!race) handle(kit, body, x, high(body, x, 0.8), cue.flush ? base : cue.low?.finish ? CHROME : PLASTIC, cue.flush ? 'gloss' : !cue.low?.finish);
  if (house) mirrors(kit, house, profile.mirror, house.curves[1](profile.mirror) + 0.1, pick(cue.roof === 'accent' ? 'accent' : null, colours), 'gloss', cue.flush ? 0.75 : 1);
  else mirrors(kit, body, profile.mirror, high(body, profile.mirror, 0.78), base, 'gloss', 0.8);
  cue.nose(kit, m); cue.tail(kit, m); cue.side(kit, m);
  lid(kit, m);
  towEyes(kit, body, cue.skids);
  if (!race) skids(kit, body, cue.skids);
  // Somebody's name, on a van with room for it.
  if (profile.blank) for (const s of BOTH) {
    const y = house.curves[1](-0.9), [a, b] = [profile.blank[0] + 0.3, profile.blank[1] - 0.16];
    if (extras.includes('rails')) kit.add(house.panel([[a, y + 0.3], [b, y + 0.3], [b, y + 0.7], [a, y + 0.7]], s, 0.02), PLASTIC, true);
    else kit.add(house.panel([[a, y + 0.26], [b, y + 0.26], [b, y + 0.76], [a, y + 0.76]], s, 0.02), accent, 'gloss');
  }
  for (const extra of extras) EXTRAS[extra](kit, m);
  if (race || stripped) {
    if (house && !profile.blank) cage(kit, house, [profile.seats[0][0] - 0.95, profile.seats[0][0] - 0.3, profile.mirror - 0.2].filter((x) => house.top(x) - house.curves[1](x) > 0.34), 0xe8e6de, profile.floor - 0.12);
    // A ring to be towed by, and a switch for the marshals.
    const [x, y, z] = body.spot(1, high(body, body.x1, 0.3), 0.5, 0.03);
    kit.put([x, y, z], new THREE.TorusGeometry(0.055, 0.016, 7, 18), RED, true);
  }
  if (race) raceKit(kit, made, colours);
  inside(kit, made, colours);
}

/** Every body is measured once. */
const kept = new Map();
const made = (hull) => { if (!kept.has(hull)) { const { id, race } = RANGE_BODIES[hull]; kept.set(hull, build(id, race)); } return kept.get(hull); };

export const RANGE_DRAWINGS = Object.fromEntries(Object.keys(RANGE_BODIES).map((hull) => [hull, (kit, colours) => draw(kit, made(hull), { ...colours, stripped: colours.stripped || RANGE_BODIES[hull].race })]));

/** Where the number, the stickers and the tethers go: see FITTINGS in makerBodies.js. A road machine has no number until it races. */
export const RANGE_FITTINGS = Object.fromEntries(Object.keys(RANGE_BODIES).map((hull) => {
  const { body, house, profile, cue } = made(hull), [nx, f, size] = profile.number, x = nx * (body.x1 / PROFILES[RANGE[RANGE_BODIES[hull].id].style].body.at(-1)[0]);
  const onHouse = f > 0.9, shell = onHouse ? house : body, y = onHouse ? house.curves[1](x) + 0.5 : high(body, x, f), z = shell.wide(x, y) + (onHouse ? 0.035 : 0.02);
  const ink = { ink: '#15130f', paper: '#f4f1ea', font: cue === CUES.luxury ? '900 140px Georgia, serif' : '900 140px "Arial Black", Arial, sans-serif' };
  const ad = (/** @type {number} */ ax) => { const ay = high(body, ax, 0.5); return [ax, ay, body.wide(ax, ay) + 0.012, 0.38, 0]; };
  return [hull, { long: body.x1 - body.x0, half: body.wide(0, -0.1), tow: eye(body), plain: true, number: [x, y, z, size, 0, 0, ink], ads: [ad(-0.62), ad(body.x1 - 0.72), ad(body.x0 + 0.5)], badge: null }];
}));

/* ---------- Their engines: tables like the makers' own (engineDress.js), and the same arguments ---------- */

/** A cowl from end to end, so there is nothing hot, sharp or loud to touch. */
function cowl(kit, { tail, back, front, I, colors }, { rows, low, face }) {
  const x0 = tail + 0.02, x1 = front + 0.42 * I / 0.72;
  const c = new Shell(rows.map(([k, h, w, r, y = 0]) => [x0 + (x1 - x0) * k, (y - h) * I, (y + h) * I, w * I * 0.98, w * I, r * I, r * I, 0.02, 0.02]), { bow: [0, 0.12 * I / 0.72] });
  c.draw(kit, colors.base, 'gloss', low && { to: low.to, color: low.color ? pick(low.color, colors) : PLASTIC, finish: low.finish ?? true }, 36);
  face(kit, c, { I, accent: colors.accent });
  // The hush kit on the tail, and where the mechanic gets in.
  const r = rows[0][1] * I * 0.92;
  kit.add(lathe([[r, tail + 0.06], [r * 0.98, tail - 0.25], [r * 0.9, back - 0.12], [r * 0.74, back - 0.13], [r * 0.72, back + 0.2]], 28), 0x5c5e60);
  for (const k of [0.3, 0.72]) { const x = x0 + (x1 - x0) * k; seam(kit, c, [[x, -0.25 * I], [x, 0.6 * I]], 0.007); }
}
const cowls = Object.entries(CUES).filter(([maker, { cowl: it }]) => it && Object.hasOwn(ROAD_MAKERS, maker));
export const RANGE_INTAKES = Object.fromEntries(cowls.map(([maker, { cowl: it }]) => [maker, (kit, place) => cowl(kit, place, it)]));
export const RANGE_MOUTHS = Object.fromEntries(cowls.map(([maker]) => [maker, [0.56, 0.7, 0.7, 2, 0]]));
