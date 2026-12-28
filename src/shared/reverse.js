/**
 * Runs a track the other way round. reversed(def, changes) takes a track's data (tracks.js) and gives the data of
 * the same place driven backwards: every wall, rock, shortcut, pit lane and hazard stays where it stands in the
 * world, and only what depends on the way you come at it changes (a jump's ramp stands on the other side of
 * its rubble or its crack). Everything else is worked out from the data when the track is loaded: the AI's racing line,
 * the start and its grid, the arrows and the cameras.
 *
 * It works on data alone, so it runs once, before any track is loaded.
 */
import { SAMPLE_SPACING } from './config.js';

const flip = (v) => (v === 0 ? 0 : -v);                    // no -0 in the data
const flipAll = (list) => list.map(flip);

/**
 * def: the track to turn round. changes: what the reversed one has of its own: at least an id, a name, a blurb and a
 * dryLapSeconds, and any field that needs to differ from what turning it round gives.
 */
export function reversed(def, changes, rework) {
  if (def.open && def.startAt == null) throw new Error(`${def.id} has no start line`);
  // The start line is at 0 and stays there on a circuit; an open track's two ends swap.
  const at = (f) => (f === 0 && !def.open ? 0 : 1 - f);
  const along = (f) => 1 - f;                              // on a shortcut or the pit lane, always open
  const zone = ([from, to]) => [at(to), at(from)];
  const spot = (where) => ([f, lateral, ...rest]) => [where(f), flip(lateral), ...rest];
  const walls = (where) => (list) => list.map(([f, neg, pos]) => [where(f), pos, neg]);
  const patch = (p) => ({ ...p, from: at(p.to), to: at(p.from), lo: flip(p.hi), hi: flip(p.lo) });
  const branch = (s) => ({ ...s, from: at(s.to), to: at(s.from), via: [...s.via].reverse(), ...some({ walls: s.walls && walls(along)(s.walls), rocks: s.rocks?.map(spot(along)) }) });
  const onRoute = (route, f) => (route ? along(f) : at(f));

  /** The ramp goes to the far side of its rubble, which is then as far past the lip as it was before. */
  function ramp(r) {
    if (!r.rubble) throw new Error(`${def.id}: a ramp with nothing behind it could go anywhere the other way, so give its reversed track ramps of its own`);
    const rows = r.rubble.map(([ahead]) => ahead), back = Math.min(...rows) + Math.max(...rows);
    return { ...r, at: onRoute(r.route, r.at), back, rubble: r.rubble.map(([ahead, laterals]) => [back - ahead, flipAll(laterals)]).reverse() };
  }
  /** A crack's far edge is now its near one, and the ramps lie along that. */
  const fault = (f) => ({ ...f, at: onRoute(f.route, f.at), back: Math.ceil(f.span / SAMPLE_SPACING), ramps: f.ramps.map(([lateral, half]) => [flip(lateral), half]) });

  const turned = {
    ...def,
    ...some({
      controlPoints: def.open ? [...def.controlPoints].reverse() : [def.controlPoints[0], ...def.controlPoints.slice(1).reverse()],
      walls: def.walls && walls(at)(def.walls),
      course: def.course?.map(spot(at)),
      gates: def.gates?.map(at).sort((a, b) => a - b),
      obstacles: def.obstacles.map(spot(at)),
      wrecks: def.wrecks?.map(spot(at)),
      shortcuts: def.shortcuts.map(branch),
      pit: def.pit && { ...branch(def.pit), box: zoneAlong(def.pit.box), limiter: zoneAlong(def.pit.limiter) },
      ramps: def.ramps.map(ramp),
      faults: def.faults?.map(fault),
      gardens: def.gardens?.map(patch),
      vents: def.vents?.map(patch),
      rockfalls: def.rockfalls?.map((r) => ({ ...r, at: at(r.at), lateral: flip(r.lateral) })),
      hotZones: def.hotZones.map(zone),
      crust: def.crust.map(zone),
      bridges: def.bridges?.map(at),
      arches: def.arches?.map(at),
      landmarks: def.landmarks?.map((m) => ({ ...m, at: at(m.at), side: flip(m.side), turn: (m.turn ?? 0) + 180 })),
      // A runway is numbered by the way you come at it: 9 from one end is 27 from the other.
      runways: def.runways?.map((r) => ({ from: at(r.to), to: at(r.from), number: (r.number + 17) % 36 + 1 })),
    }),
    ...changes,
    reverseOf: def.id,
  };
  return { ...turned, ...rework?.(turned) };
}

const zoneAlong = ([from, to]) => [1 - to, 1 - from];
/** Only the fields that are there: a track without any wrecks has no list of them. */
const some = (fields) => Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined));
