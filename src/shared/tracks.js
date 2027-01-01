/**
 * The tracks. Each one is plain data: track.js builds the centrelines, walls, ramps and rocks from it,
 * and the client's scene.js dresses it with the look described under `look`.
 *
 *   id, name, blurb        what the menus show
 *   kinds                  what the track tests (KINDS below): its main kind, then at most one more
 *   style                  how it is laid out (STYLES below)
 *   halfWidth              distance from the main track's centre to its walls
 *   controlPoints          main track centreline (x, z). A closed Catmull-Rom curve runs through them
 *   dryLapSeconds          rough lap time without afterburner, for the fuel-to-finish estimate (measured with
 *                          the AI on dry laps, so the HUD tick and the AI's fuel budget fit the track)
 *   obstacles              rock pillars on the main track: [fraction of lap, lateral offset, radius].
 *                          Positive lateral offset is to the right of the racing direction
 *   shortcuts              narrow routes that leave the main track and rejoin it further round the lap.
 *                          from / to: lap fractions where it leaves and rejoins. via: control points (x, z)
 *                          in between. rocks: [fraction along the shortcut, lateral, radius]. covered: drawn as a tunnel.
 *                          crust: salt crust all the way (spray, like `crust` below)
 *   ramps                  route: 0 for the main track, 1 for the first shortcut, and so on. at: fraction along
 *                          that route. rubble: low rocks just past the ramp that a pod in the air clears, as rows
 *                          of [samples past the lip, [lateral offsets]]. Each leaves a narrow way round.
 *                          launch: how much harder than a normal ramp it throws a pod up (the stadium's big
 *                          ramps, built taller and steeper to match)
 *                          back: samples to put the lip before that (reverse.js; a fault's near edge too)
 *   faults                 cracks across the whole open ground that no pod can drive over: { route, at, span,
 *                          ramps }. at: fraction along the route where the near edge is; span: how wide the
 *                          crack is (units). ramps: [lateral, half width] the race organisers have laid across it,
 *                          with gaps between: a pod has to go for one. Missing them drops the pod in (a wreck
 *                          without damage: the crew lifts it out past the far edge)
 *   hotZones               stretches of the main track [from, to] (lap fractions) where the air is so hot the
 *                          engines heat up faster (heatMult). Only changes heat, never handling
 *   gardens                rock gardens: patches of loose rock on the road, { from, to (lap fractions), lo, hi (laterals) }.
 *                          Slow, slippery and hard on the pod. Leave clean road beside each
 *   rockfalls              where boulders come down: { at, lateral, radius, period, rest, phase }. Every period seconds
 *                          one falls (phase seconds into its cycle at the start), and lies there for rest seconds
 *   vents                  furnace vents: { from, to, lo, hi, period, on, phase }. Gratings that blast hot air for
 *                          the first on seconds of every period. Only change heat, like hotZones. Leave road beside them
 *   crust                  stretches [from, to] of cracked salt crust: pods kick up spray there (visual only)
 *   walls                  [lap fraction, negative side, positive side] keyframes: walls that open out and close in
 *                          along the lap, instead of halfWidth all the way (see also Open courses below)
 *   marked                 true: the wall feet, tight bends and rocks are marked with lamps and paint, for a track
 *                          too dark to read without (client/trackMarks.js, looks only)
 *   look                   colours and set dressing for the client (see scene.js). wideScenery: spread the mesas over
 *                          the whole track's ground (a big circuit). lake: water inside the lap { color, inset }
 *   landmarks              what stands beside the road, looks only (client/landmarks.js): { kind, at (lap fraction), side
 *                          (1 or -1), out (from the wall to its middle), turn (degrees from the way the road runs) },
 *                          and what else its kind takes
 *   runways                straights painted as a runway, looks only: { from, to, number }
 *
 *   fuelLoad               fuel for the race, as a fraction of a full tank. Below 1 (a sprint): everyone starts part
 *                          full. Above 1 (a long race): everyone gets extra tanks strapped on, in proportion to
 *                          their own, so a pod with a bigger tank still carries more. Fuel is weight either way
 *   usefulFuel             fuel (units) a stock frame has a use for over the race, where that is less than a tankful: the
 *                          bends leave little room for the afterburner. The crew loads no more (raceSetup.js). Measured
 *   dryPower               average revs for the fuel estimate (left out: DRY_CRUISE_POWER, a circuit with bends to
 *                          lift for; 1 is flat out all the way)
 *
 * Sprints (kinds: ['sprint', ...]) are point-to-point instead of a circuit, for the Sprint race type:
 *   open                   the centreline runs from the first control point to the last, it doesn't loop
 *   laps                   1: a sprint is one run from the start line to the finish line
 *   startAt                distance from the start of the centreline to the start line (the grid is behind it)
 *   runOff                 distance past the finish line to stop in, before the barrier at the end
 *   grid                   starting places [samples behind the line, lateral offset], one per pod, all abreast
 *   lanes                  lane markings painted down the road (visual only for you; the AI keeps to its lane).
 *                          Left out: no lanes, and the AI spreads from the grid onto its racing line
 *   dryLapSeconds          here: rough time from start to finish without afterburner
 *   The finish line is the speed trap: every pod's speed across it is recorded (race.js).
 *
 * Open courses (Wreckers Basin): wide walled ground with a marked course through it.
 *   walls                  [lap fraction, negative side, positive side] keyframes: wall distances eased between
 *                          them (and pulled in round tight bends). Shortcuts may have their own walls too
 *   course                 [lap fraction, sideways shift, half width] keyframes: the marked course (marker posts).
 *                          Off it is rough ground: slower, less grip, and it shakes a fast pod apart (clatter)
 *   gates                  lap fractions of checkpoint gates on the marked course. Missing one costs a short
 *                          power penalty (tuning: gatePenalty)
 *   wrecks                 [lap fraction, lateral, radius]: old pod hulks, solid like rock pillars
 *   arches                 lap fractions of stone arches over the course (visual only)
 *   pit                    a pit lane, built like a shortcut (from, to, halfWidth, via). box / limiter: fractions
 *                          along the lane of the crew's box and the speed-limited stretch. The crew works on its own
 *                          spare: the race needs no stop, so the AI only comes in badly damaged
 *   look.rough             colours of the rough ground.
 *
 * A track may cross itself (the stadium tracks). track.js finds the crossroads, and the road stays open
 * across them: no walls, and pods can drive straight over. Ramps just before one let pods jump it.
 *
 * reversed() (reverse.js) turns a track round to make another one: they are below the list of TRACKS.
 */
import { reversed } from './reverse.js';

/** Rubble rows that leave the left side open; mirror the laterals to leave the right side open. */
const RUBBLE_LEFT_OPEN = [[5, [-11, -5.5, 0, 5.5, 11, 16.5]], [6, [-12.5, -7, -1.5, 4, 9.5, 15]]];
const mirror = (rows) => rows.map(([ahead, lats]) => [ahead, lats.map((l) => -l)]);

/**
 * Two rows of rubble across a wider road, 5.5 apart, leaving a way round about 12 wide on one side.
 * half: the road's half width. open: the side left open, 1 (positive lateral) or -1.
 */
function rubbleRows(half, open) {
  const row = (shift) => {
    const out = [];
    for (let lat = -half + 3 + shift; lat <= half - 12; lat += 5.5) out.push(Math.round(lat * open * 10) / 10);
    return out;
  };
  return [[5, row(0)], [6, row(2.5)]];
}

/**
 * Control points for a track laid out like a purpose-built circuit: straights and constant-radius bends.
 * start: [x, z], heading: degrees (0 = +x, 90 = +z). legs: ['straight', length] or
 * ['left' | 'right', degrees, radius]. Points come every 30 units or so; the last leg should end back at start.
 * open: a point-to-point track (a sprint) instead, which ends wherever the last leg does.
 */
function layout(start, heading, legs, { open = false } = {}) {
  const out = [];
  let [x, y] = start, h = heading * Math.PI / 180;
  for (const [kind, a, radius] of legs) {
    if (kind === 'straight') {
      const n = Math.max(1, Math.round(a / 30));
      for (let k = 0; k < n; k++) { out.push([x, y]); x += Math.cos(h) * a / n; y += Math.sin(h) * a / n; }
      continue;
    }
    const sign = kind === 'left' ? 1 : -1, turn = a * Math.PI / 180;
    const n = Math.max(2, Math.round(turn * radius / 30));
    const cx = x - Math.sin(h) * radius * sign, cy = y + Math.cos(h) * radius * sign;
    for (let k = 0; k < n; k++) {
      out.push([x, y]);
      h += sign * turn / n;
      x = cx + Math.sin(h) * radius * sign; y = cy - Math.cos(h) * radius * sign;
    }
  }
  if (open) out.push([x, y]);
  return out.map(([px, py]) => [Math.round(px * 10) / 10, Math.round(py * 10) / 10]);
}

/** Look shared by the stadium tracks: a purpose-built arena out in the desert. */
const STADIUM_LOOK = {
  sky: 0xdcc6a8, fogNear: 320, fogFar: 1100,
  hemiSky: 0xfff4e2, hemiGround: 0x8a6a4a, hemiIntensity: 1.0, sunColor: 0xffe6c4, sunIntensity: 2.3,
  ground: { base: '#b9936a', speckles: [['#a07a52', 900, 1.6], ['#d2ad84', 500, 1.2], ['#7f5c3c', 160, 2.2]] },
  surface: { base: '#8c7764', streak: '#3e3026', band: '#e9e2d4', speckles: [['#6f5d4d', 700, 1.4], ['#a8937e', 400, 1.1]] },
  walls: 'stadium',
  wallLow: [0.55, 0.53, 0.50], wallHigh: [0.72, 0.70, 0.66], wallTop: [0.82, 0.80, 0.76],
  scenery: 'mesas', sceneryColor: 0xb8714a,
  rock: 0x8a5a3c,
  dust: [0.80, 0.68, 0.52],
};

/** Look shared by Desert Canyon and the Canyon Dash: sandstone canyon. */
const DESERT_LOOK = {
  sky: 0xe9c9a0, fogNear: 260, fogFar: 950,
  hemiSky: 0xfff1dc, hemiGround: 0x9a6a40, hemiIntensity: 1.0, sunColor: 0xffe2b8, sunIntensity: 2.4,
  ground: { base: '#c89a6a', speckles: [['#a77a4f', 900, 1.6], ['#e0b88a', 500, 1.2], ['#8a5f3c', 160, 2.2]] },
  surface: { base: '#a8805a', streak: '#5a3a22', band: '#5b3b22', speckles: [['#7d5a3a', 700, 1.4], ['#c79f75', 400, 1.1]] },
  walls: 'canyon',
  wallLow: [0.62, 0.32, 0.19], wallHigh: [0.80, 0.46, 0.27], wallTop: [0.86, 0.62, 0.40],
  scenery: 'mesas', sceneryColor: 0xb8714a,
  rock: 0x8a5a3c,
  dust: [0.84, 0.69, 0.50],
};

/** Look shared by Foundry Canyon and the Slag Run: dark mining country, glowing slag. */
const FOUNDRY_LOOK = {
  sky: 0x9e8474, fogNear: 220, fogFar: 850,
  hemiSky: 0xffd6b8, hemiGround: 0x4a2a20, hemiIntensity: 0.85, sunColor: 0xffc898, sunIntensity: 2.1,
  ground: { base: '#5b4038', speckles: [['#3e2a24', 900, 1.6], ['#7a5a48', 500, 1.2], ['#2a1c18', 200, 2.4]] },
  surface: { base: '#5d4a42', streak: '#241a16', band: '#2a1c18', speckles: [['#3c2e28', 800, 1.4], ['#7d665a', 400, 1.1]] },
  walls: 'canyon',
  wallLow: [0.22, 0.20, 0.19], wallHigh: [0.46, 0.32, 0.25], wallTop: [0.38, 0.33, 0.30],
  wallScale: 1.3,
  scenery: 'spoil', sceneryColor: 0x4d3a33,
  rock: 0x3a2e2a,
  dust: [0.45, 0.38, 0.34],
  glow: 0xff6a1a,
};

/** Look shared by the salt sprints: a long lake bed under a clear sky. */
const SALT_SPRINT_LOOK = {
  sky: 0xcfe2ee, fogNear: 500, fogFar: 2000,
  hemiSky: 0xffffff, hemiGround: 0xb8c4cc, hemiIntensity: 1.1, sunColor: 0xfff6e8, sunIntensity: 2.2,
  ground: { base: '#f0eee9', speckles: [['#dcd8cf', 900, 1.6], ['#ffffff', 600, 1.4], ['#c9c3b8', 160, 2.0]] },
  surface: { base: '#b8b0a2', streak: '#6e675c', band: '#8a8276', speckles: [['#a39b8d', 700, 1.4], ['#d4cec3', 400, 1.1]] },
  walls: 'berm',
  wallLow: [0.70, 0.68, 0.64], wallHigh: [0.86, 0.85, 0.82], wallTop: [0.98, 0.98, 0.96],
  scenery: 'mountains', sceneryColor: 0x8c97a6,
  rock: 0xc8c2b6,
  dust: [0.95, 0.95, 0.93],
};

/** An airfield nobody lands at any more: grey concrete on the edge of the salt, under a big sky. */
const AIRFIELD_LOOK = {
  sky: 0xcadfeb, fogNear: 420, fogFar: 1700,
  hemiSky: 0xffffff, hemiGround: 0xa8a48c, hemiIntensity: 1.05, sunColor: 0xfff3dc, sunIntensity: 2.3,
  ground: { base: '#c9bf9c', speckles: [['#a79f74', 1000, 1.8], ['#dfd8bd', 600, 1.4], ['#8d8a5c', 260, 2.4]] },
  surface: { base: '#8b8a86', streak: '#3a3937', band: '#6d6b66', speckles: [['#75736f', 700, 1.4], ['#a3a19b', 400, 1.1]] },
  walls: 'drums',
  wallLow: [0.56, 0.55, 0.52], wallHigh: [0.74, 0.73, 0.69], wallTop: [0.84, 0.83, 0.79],
  scenery: 'mountains', sceneryColor: 0x8c97a6,
  rock: 0xa9a59b,
  dust: [0.80, 0.76, 0.64],
};
/** Standby Field: two runways and the perimeter road that joins them. */
const STANDBY_LEGS = [
  ['straight', 420], ['left', 120, 85], ['straight', 330], ['right', 60, 120], ['straight', 140], ['left', 150, 80], ['straight', 576.8],
  ['left', 60, 150], ['straight', 260.9], ['left', 90, 85], ['straight', 200],
];

/** The bed of the old harbour, pale and hazy, with weed that dried where it lay. */
const HARBOUR_LOOK = {
  sky: 0xc6d6d6, fogNear: 420, fogFar: 1900,
  hemiSky: 0xf4fbff, hemiGround: 0x94907e, hemiIntensity: 1.05, sunColor: 0xfff0d6, sunIntensity: 2.2,
  ground: { base: '#b9ae97', speckles: [['#8f8a70', 1100, 2.0], ['#d3cab4', 600, 1.4], ['#66704f', 300, 2.8]] },
  surface: { base: '#7f8480', streak: '#343a3a', band: '#626a68', speckles: [['#6a706d', 700, 1.4], ['#9aa09a', 400, 1.1]] },
  walls: 'quay',
  wallLow: [0.42, 0.44, 0.40], wallHigh: [0.66, 0.66, 0.60], wallTop: [0.80, 0.79, 0.73],
  scenery: 'mountains', sceneryColor: 0x8b9aa0,
  rock: 0x9a978a,
  dust: [0.74, 0.70, 0.60],
};
/** Low Tide: in through the harbour mouth, round the docks and home along the sea wall. */
const LOW_TIDE_LEGS = [
  ['straight', 520], ['left', 90, 85], ['straight', 330], ['right', 60, 140], ['straight', 120], ['left', 45, 170], ['straight', 300],
  ['right', 75, 90], ['straight', 60], ['left', 150, 80], ['straight', 300], ['left', 75, 120], ['straight', 1429.9],
  ['left', 60, 220], ['straight', 56.7], ['left', 75, 78], ['straight', 260],
];

/** Garrison's testing yard: bare concrete in dusty scrub. */
const YARD_LOOK = {
  sky: 0xd9d6c0, fogNear: 400, fogFar: 1600,
  hemiSky: 0xfffbe8, hemiGround: 0x8f8a68, hemiIntensity: 1.0, sunColor: 0xffecc8, sunIntensity: 2.3,
  ground: { base: '#aa9d80', speckles: [['#827d5a', 1200, 2.2], ['#c6bb9c', 600, 1.4], ['#5f6238', 420, 2.8]] },
  surface: { base: '#a19e94', streak: '#4a463c', band: '#7d7a70', speckles: [['#86837a', 700, 1.4], ['#bab7ac', 400, 1.1]] },
  walls: 'traps',
  wallLow: [0.52, 0.51, 0.46], wallHigh: [0.70, 0.69, 0.63], wallTop: [0.80, 0.79, 0.73],
  scenery: 'mountains', sceneryColor: 0x9a937c,
  rock: 0xa8a394,
  dust: [0.72, 0.66, 0.48],
};
/** Proving Ground: slow bends and short straights, with a hairpin round Tank Turn at the far end. */
const PROVING_LEGS = [
  ['straight', 300], ['left', 90, 72], ['straight', 330], ['left', 90, 72], ['straight', 230], ['right', 90, 75], ['straight', 130],
  ['left', 180, 70], ['straight', 604], ['left', 90, 75], ['straight', 70],
];

/** A country road in the last of the evening sun. */
const EVENING_LOOK = {
  sky: 0xf0c49a, fogNear: 420, fogFar: 1900,
  hemiSky: 0xffe2c4, hemiGround: 0x7d7058, hemiIntensity: 0.95, sunColor: 0xffd3a4, sunIntensity: 2.4,
  ground: { base: '#ad9d78', speckles: [['#828054', 1300, 2.2], ['#cbbb93', 600, 1.4], ['#646b3c', 480, 2.8]] },
  surface: { base: '#9c8c7a', streak: '#4a3d34', band: '#e6dac2', speckles: [['#80715f', 700, 1.4], ['#b7a691', 400, 1.1]] },
  walls: 'hedge',
  wallLow: [0.50, 0.44, 0.36], wallHigh: [0.70, 0.62, 0.50], wallTop: [0.78, 0.70, 0.58],
  scenery: 'mountains', sceneryColor: 0xa9808a,
  rock: 0xa8937a,
  dust: [0.78, 0.66, 0.48],
};
/** The Long Way Home: from the chapel to the hotel, and nobody in a hurry to get there. */
const LONG_WAY_LEGS = [
  ['straight', 380], ['left', 70, 150], ['straight', 260], ['right', 60, 180], ['straight', 180], ['left', 130, 130], ['straight', 300],
  ['right', 70, 170], ['straight', 160], ['left', 120, 140], ['straight', 380.8], ['left', 60, 220], ['straight', 1120.5], ['left', 110, 130], ['straight', 200],
];

/** Early morning in the suburbs. */
const MORNING_LOOK = {
  sky: 0xd3dcec, fogNear: 450, fogFar: 1900,
  hemiSky: 0xf4f4ff, hemiGround: 0x8f9180, hemiIntensity: 1.05, sunColor: 0xffe6c8, sunIntensity: 2.1,
  ground: { base: '#a9a683', speckles: [['#7d8158', 1200, 2.2], ['#c6c19e', 600, 1.4], ['#5f7046', 460, 2.8]] },
  surface: { base: '#83838a', streak: '#37373d', band: '#ecebe4', speckles: [['#6d6d74', 700, 1.4], ['#9d9da4', 400, 1.1]] },
  walls: 'hedge',
  wallLow: [0.52, 0.52, 0.52], wallHigh: [0.72, 0.71, 0.69], wallTop: [0.82, 0.81, 0.79],
  scenery: 'mountains', sceneryColor: 0x8f95ad,
  rock: 0xa5a49a,
  dust: [0.74, 0.73, 0.66],
};
/** The stewards' park: mown grass, white lines, and stones along the edge to keep people off it. */
const PARK_LOOK = {
  sky: 0xc4dff0, fogNear: 420, fogFar: 1700,
  hemiSky: 0xffffff, hemiGround: 0x8a9a6c, hemiIntensity: 1.05, sunColor: 0xfff4e0, sunIntensity: 2.2,
  ground: { base: '#93a368', speckles: [['#7c8f54', 1000, 2.2], ['#aab980', 600, 1.4], ['#6c7f48', 300, 2.6]] },
  surface: { base: '#7d7f84', streak: '#36383c', band: '#f2f0ea', speckles: [['#696b70', 700, 1.4], ['#95979c', 400, 1.1]] },
  rough: { base: '#8fa562', speckles: [['#7a914f', 1400, 2.4], ['#a7bb7a', 700, 1.8], ['#c9bf97', 200, 2.4]] },
  walls: 'stadium',
  wallLow: [0.60, 0.60, 0.60], wallHigh: [0.80, 0.80, 0.79], wallTop: [0.90, 0.90, 0.88],
  scenery: 'mountains', sceneryColor: 0x8fa3ab,
  rock: 0xb0aca0,
  dust: [0.70, 0.72, 0.56],
};
/** Vellani's own hills, at noon. */
const VELLANI_LOOK = {
  sky: 0xb9d7ec, fogNear: 420, fogFar: 1900,
  hemiSky: 0xffffff, hemiGround: 0xa08e66, hemiIntensity: 1.05, sunColor: 0xfff0d2, sunIntensity: 2.4,
  ground: { base: '#bfa873', speckles: [['#8f8f55', 1200, 2.4], ['#d8c592', 600, 1.4], ['#71803f', 460, 2.8]] },
  surface: { base: '#8a8682', streak: '#3b3734', band: '#efeae0', speckles: [['#75716d', 700, 1.4], ['#a3a09b', 400, 1.1]] },
  walls: 'kerbs',
  wallLow: [0.62, 0.55, 0.46], wallHigh: [0.82, 0.74, 0.62], wallTop: [0.90, 0.84, 0.74],
  scenery: 'mountains', sceneryColor: 0x8a9b8d,
  rock: 0xb09f80,
  dust: [0.80, 0.72, 0.54],
};
/** A farm at harvest time. */
const FARM_LOOK = {
  sky: 0xcfe0e4, fogNear: 420, fogFar: 1700,
  hemiSky: 0xfffdf0, hemiGround: 0x9c8a52, hemiIntensity: 1.05, sunColor: 0xffeac0, sunIntensity: 2.4,
  ground: { base: '#c2a95e', speckles: [['#a08a45', 1400, 2.2], ['#dcc67f', 800, 1.6], ['#7f7f3d', 380, 2.6]] },
  surface: { base: '#94785a', streak: '#4a3626', band: '#6f553c', speckles: [['#7a6048', 800, 1.6], ['#b09472', 400, 1.2]] },
  walls: 'bales',
  wallLow: [0.42, 0.34, 0.22], wallHigh: [0.56, 0.46, 0.30], wallTop: [0.62, 0.52, 0.34],
  scenery: 'mountains', sceneryColor: 0x97a08c,
  rock: 0x9c8a68,
  dust: [0.76, 0.64, 0.44],
};
/** The old state highway: a wide dry plain with nothing on it for miles. */
const HIGHWAY_LOOK = {
  sky: 0xe4d2b4, fogNear: 500, fogFar: 2200,
  hemiSky: 0xfff4e0, hemiGround: 0x9a7a54, hemiIntensity: 1.0, sunColor: 0xffe4b8, sunIntensity: 2.4,
  ground: { base: '#bd9a6c', speckles: [['#957347', 1100, 2.0], ['#d8bb8e', 600, 1.4], ['#7d7443', 260, 2.8]] },
  surface: { base: '#77736e', streak: '#2f2c29', band: '#e8d9a8', speckles: [['#625e59', 700, 1.4], ['#918d86', 400, 1.1]] },
  walls: 'rails',
  wallLow: [0.46, 0.44, 0.40], wallHigh: [0.62, 0.60, 0.55], wallTop: [0.72, 0.70, 0.64],
  scenery: 'mountains', sceneryColor: 0xa88a74,
  rock: 0x9a7a5a,
  dust: [0.80, 0.66, 0.46],
};
const PLINTH_LEGS = [
  ['straight', 420], ['right', 40, 220], ['straight', 200], ['left', 110, 82], ['straight', 360], ['left', 70, 160], ['straight', 120],
  ['right', 100, 80], ['straight', 130], ['left', 150, 90], ['straight', 670.7], ['right', 40, 200], ['straight', 180], ['left', 110, 85],
  ['straight', 665.8], ['left', 100, 80], ['straight', 260],
];
/** The Brothers: the first half never lets you lift, the second never lets you settle. */
const BROTHERS_LEGS = [
  ['straight', 380], ['left', 80, 240], ['straight', 300], ['right', 50, 260], ['straight', 260], ['left', 120, 200], ['straight', 385.2],
  ['left', 100, 75], ['straight', 120], ['right', 140, 72], ['straight', 110], ['left', 150, 72], ['straight', 140], ['right', 90, 75],
  ['straight', 100], ['left', 90, 72], ['straight', 957], ['left', 100, 85], ['straight', 150],
];
const TULLY_LEGS = [
  ['straight', 620], ['left', 100, 110], ['straight', 300], ['right', 120, 85], ['straight', 260], ['left', 170, 90], ['straight', 99],
  ['right', 50, 150], ['straight', 260], ['left', 120, 100], ['straight', 1349.1], ['left', 140, 110], ['straight', 220],
];
const MERIDIAN_LEGS = [
  ['straight', 700], ['left', 50, 200], ['straight', 140], ['right', 80, 110], ['straight', 120], ['left', 75, 120], ['straight', 1250],
  ['left', 135, 90], ['straight', 1500], ['right', 35, 320], ['straight', 700], ['left', 110, 85], ['straight', 300], ['right', 95, 95],
  ['straight', 260], ['left', 110, 130], ['straight', 915.6], ['left', 40, 300], ['straight', 80.8], ['left', 50, 150], ['straight', 620],
];

/** Centrelines of the bigger circuits, as legs for layout(). Each ends back where it starts. */
const MIRROR_LEGS = [
  ['straight', 450], ['left', 30, 700], ['straight', 500], ['left', 140, 300], ['straight', 23], ['left', 30, 800], ['straight', 1003], ['left', 160, 270], ['straight', 150],
];
const MESA_LEGS = [
  ['straight', 480], ['left', 55, 220], ['straight', 430], ['right', 95, 75], ['straight', 110], ['left', 150, 75],
  ['straight', 686.8], ['right', 35, 150], ['left', 70, 130], ['right', 105, 140], ['straight', 420], ['left', 110, 90],
  ['straight', 420], ['left', 60, 320], ['straight', 560], ['right', 90, 75], ['straight', 240], ['left', 120, 120],
  ['straight', 230], ['left', 75, 130], ['straight', 420], ['right', 150, 85], ['straight', 260], ['left', 90, 160],
  ['straight', 178.4], ['left', 45, 260], ['straight', 480], ['right', 45, 180], ['straight', 260], ['left', 105, 110],
  ['straight', 420],
];

const SMELTER_LEGS = [
  ['straight', 360], ['left', 80, 150], ['straight', 220], ['right', 45, 150], ['straight', 220], ['left', 115, 110],
  ['straight', 155.4], ['left', 60, 200], ['straight', 200], ['right', 60, 130], ['straight', 200], ['left', 110, 95],
  ['straight', 38.1], ['right', 50, 140], ['straight', 240], ['left', 90, 140], ['straight', 260], ['left', 60, 180],
  ['straight', 220],
];
const ROCKFALL_LEGS = [
  ['straight', 500], ['left', 70, 130], ['straight', 300], ['right', 100, 85], ['straight', 200], ['left', 160, 80],
  ['straight', 61.7], ['right', 60, 130], ['straight', 260], ['left', 120, 95], ['straight', 300], ['right', 50, 120],
  ['straight', 160], ['left', 90, 85], ['straight', 370.8], ['right', 60, 110], ['straight', 260], ['left', 100, 110],
  ['straight', 540], ['left', 90, 120], ['straight', 200],
];
/** Paler and dustier than Wreckers Basin, with the striped hills far off. */
const BADLANDS_LOOK = {
  sky: 0xe6d3bd, fogNear: 260, fogFar: 950, wideScenery: true,
  hemiSky: 0xfff3e2, hemiGround: 0x8f6f58, hemiIntensity: 1.0, sunColor: 0xffe8c8, sunIntensity: 2.3,
  ground: { base: '#cbb193', speckles: [['#a88a6c', 900, 1.6], ['#e2cdb0', 500, 1.2], ['#86664c', 160, 2.2]] },
  surface: { base: '#9c7f68', streak: '#54392a', band: '#5b4030', speckles: [['#775c48', 700, 1.4], ['#bda188', 400, 1.1]] },
  rough: { base: '#d0b698', speckles: [['#8a6a50', 1600, 2.2], ['#ebd8bc', 700, 1.8], ['#5e4434', 500, 3.4]] },
  walls: 'canyon',
  wallLow: [0.56, 0.36, 0.28], wallHigh: [0.80, 0.62, 0.48], wallTop: [0.88, 0.76, 0.62],
  scenery: 'mesas', sceneryColor: 0xb08566,
  rock: 0x85604a,
  dust: [0.84, 0.74, 0.60],
};

const BADLANDS_LEGS = [
  ['straight', 700], ['left', 60, 280], ['straight', 520], ['right', 80, 180], ['straight', 480], ['left', 130, 180],
  ['straight', 366.2], ['right', 45, 320], ['straight', 520], ['left', 100, 210], ['straight', 560], ['right', 70, 230],
  ['straight', 260], ['left', 90, 220], ['straight', 520], ['left', 80, 260], ['straight', 41.6], ['right', 60, 220],
  ['straight', 640], ['left', 70, 240], ['straight', 780], ['right', 85, 170], ['straight', 360], ['left', 120, 180],
  ['straight', 600], ['left', 50, 300], ['straight', 420],
];

/** Track kinds: what a race there tests. Results are counted by kind in the career record. */
export const KINDS = { 'all-rounder': 'All-rounder', technical: 'Technical', speed: 'Speed', sprint: 'Sprint', 'long-haul': 'Long haul',
  endurance: 'Endurance', hazard: 'Hazard', heat: 'Heat' };
/** Track styles: how it is laid out and looks, whatever it tests. */
export const STYLES = { canyon: 'Canyon', berms: 'Wide berms', stadium: 'Stadium', 'open-course': 'Open course', 'point-to-point': 'Point to point', airfield: 'Airfield', harbour: 'Harbour', yard: 'Yard', road: 'Country road' };

export const TRACKS = [
  {
    id: 'desert',
    kinds: ['all-rounder'],
    style: 'canyon',
    music: 'desert',      // playlist in public/music/playlist.json
    name: 'Desert Grounds',
    blurb: 'Sandstone canyon with rock pillars, two jumps and the Gully shortcut.',
    halfWidth: 24,
    dryLapSeconds: 45,
    usefulFuel: 85,
    controlPoints: [
      [0, -300], [250, -320], [420, -220], [430, -40], [315, 45], [285, 160],
      [370, 280], [300, 400], [80, 380], [-60, 275], [-200, 325], [-380, 260],
      [-420, 60], [-335, -75], [-385, -205], [-235, -315],
    ],
    obstacles: [
      [0.12, -9, 3.5], [0.20, 11, 3.0], [0.33, 0, 4.0],
      [0.53, 12, 3.5], [0.63, -5, 3.0], [0.75, 12, 4.0], [0.86, -11, 3.2],
    ],
    shortcuts: [
      { name: 'Gully', from: 0.18, to: 0.405, halfWidth: 12, via: [[462, -20], [468, 60], [462, 150], [430, 245]] },
    ],
    ramps: [
      { route: 0, at: 0.445, rubble: mirror(RUBBLE_LEFT_OPEN) },
      { route: 0, at: 0.89, rubble: RUBBLE_LEFT_OPEN },
      { route: 1, at: 0.32, rubble: [[5, [-9.5, -5, -0.5, 4]], [6, [-7.5, -3, 1.5]]] },
    ],
    hotZones: [],
    crust: [],
    look: DESERT_LOOK,
  },

  {
    id: 'foundry',
    kinds: ['technical', 'heat'],
    style: 'canyon',
    music: 'foundry',      // playlist in public/music/playlist.json
    name: 'Foundry Grounds',
    blurb: 'Mining gorge: tight bends, two jumps, an old mine tunnel, and slag pools that cook your engines.',
    halfWidth: 18,
    // Opened out where six pods bunch up: the start and first bend, both jumps and the bends after the first of
    // them. Still pinched at the tunnel's mouths, and closer than anywhere else through the S-bends beside it.
    walls: [
      [0, 25, 25], [0.08, 25, 25], [0.15, 20, 20], [0.185, 20, 20], [0.225, 21, 21], [0.285, 21, 21], [0.32, 20, 20],
      [0.37, 23, 23], [0.60, 23, 23], [0.63, 21, 21], [0.67, 23, 23], [0.75, 23, 23], [0.79, 21, 21], [0.83, 22, 22], [0.90, 23, 23], [0.94, 25, 25],
    ],
    marked: true,
    dryLapSeconds: 50,
    usefulFuel: 85,
    controlPoints: [
      [0, -330], [170, -340], [300, -280], [340, -160], [255, -70], [172, -38],
      [160, 35], [225, 100], [330, 160], [370, 300], [260, 400],
      [100, 370], [-20, 318], [-120, 380], [-280, 390], [-375, 285], [-318, 170],
      [-380, 60], [-410, -80], [-330, -210], [-180, -310],
    ],
    obstacles: [
      [0.10, 14, 2.6], [0.32, -5.5, 2.4], [0.605, 8, 2.6], [0.70, -10.5, 2.4], [0.785, 7.5, 2.5],
    ],
    shortcuts: [
      // Straight through the ridge instead of round the loop: shorter, but narrow and dark.
      { name: 'Mine Tunnel', from: 0.14, to: 0.345, halfWidth: 12, covered: true, via: [[352, -120], [347, -30], [337, 70]] },
    ],
    ramps: [
      // Each on one of the few straight runs, so a pod in the air lands before the next bend. None on the
      // start straight, where it would sit among the grid.
      { route: 0, at: 0.457, rubble: rubbleRows(23, 1) },
      { route: 0, at: 0.862, rubble: rubbleRows(22, -1) },
    ],
    hotZones: [[0.36, 0.47], [0.72, 0.80]],
    heatMult: 1.4,
    crust: [],
    // Overhead rail bridges across the gorge (lap fractions). Scenery only: pods pass underneath.
    bridges: [0.08, 0.52, 0.64],
    look: FOUNDRY_LOOK,
  },

  {
    id: 'flats',
    kinds: ['speed', 'long-haul'],
    style: 'berms',
    music: 'flats',      // playlist in public/music/playlist.json
    name: 'Salt Flats Grounds',
    blurb: 'Wide open lake bed: long straights and fast sweepers. Speed is cheap, fuel is not.',
    halfWidth: 26,
    dryLapSeconds: 64,
    controlPoints: [
      [0, -440], [440, -460], [670, -370], [735, -160], [575, 40], [695, 250],
      [610, 450], [315, 525], [0, 470], [-315, 525], [-610, 450], [-715, 230],
      [-610, 40], [-695, -180], [-610, -390], [-315, -460],
    ],
    obstacles: [
      [0.30, -12, 3.0], [0.55, -13, 3.0], [0.81, -11, 3.0],
    ],
    shortcuts: [
      // Straight across the crust instead of round the kink at the east end: shorter, but narrow.
      { name: 'Crust Cut', from: 0.205, to: 0.325, halfWidth: 12, crust: true, via: [[740, -40], [735, 65], [725, 160]] },
    ],
    ramps: [
      // A pressure ridge across the far straight, with salt blocks behind it.
      { route: 0, at: 0.43, rubble: [[5, [-21, -16, -11, -6, -1, 4, 9, 14]], [6, [-18.5, -13.5, -8.5, -3.5, 1.5, 6.5, 11.5]]] },
      // A crust ridge halfway along the Crust Cut.
      { route: 1, at: 0.5, rubble: [[5, [-9, -4.5, 0, 4.5]], [6, [-6.5, -2, 2.5]]] },
    ],
    hotZones: [],
    crust: [[0.05, 0.12], [0.36, 0.42], [0.60, 0.66], [0.88, 0.95]],
    look: {
      sky: 0xcfe2ee, fogNear: 400, fogFar: 1700,
      hemiSky: 0xffffff, hemiGround: 0xb8c4cc, hemiIntensity: 1.1, sunColor: 0xfff6e8, sunIntensity: 2.2,
      ground: { base: '#f0eee9', speckles: [['#dcd8cf', 900, 1.6], ['#ffffff', 600, 1.4], ['#c9c3b8', 160, 2.0]] },
      surface: { base: '#b8b0a2', streak: '#6e675c', band: '#8a8276', speckles: [['#a39b8d', 700, 1.4], ['#d4cec3', 400, 1.1]] },
      walls: 'berm',
      wallLow: [0.70, 0.68, 0.64], wallHigh: [0.86, 0.85, 0.82], wallTop: [0.98, 0.98, 0.96],
      scenery: 'mountains', sceneryColor: 0x8c97a6,
      rock: 0xc8c2b6,
      dust: [0.95, 0.95, 0.93],
    },
  },

  {
    // Two 252 degree bowls joined by straights that cross in the middle at 72 degrees. Half the field
    // is always coming across the other way.
    id: 'crossroads',
    kinds: ['technical'],
    style: 'stadium',
    music: 'stadium',      // playlist in public/music/playlist.json
    name: 'Crossroads Stadium',
    blurb: 'Purpose-built figure of eight. The straights cross in the middle, and nobody has right of way.',
    halfWidth: 24,
    dryLapSeconds: 43,
    controlPoints: layout([166.7, 121.1], 36, [
      ['straight', 103], ['right', 252, 224.5], ['straight', 618], ['left', 252, 224.5], ['straight', 515],
    ]),
    obstacles: [],
    shortcuts: [],
    ramps: [],
    hotZones: [],
    crust: [],
    look: STADIUM_LOOK,
  },

  {
    // A trefoil knot: three straights through a triangle of crossroads, joined by 240 degree bowls.
    // Each straight jumps the first crossroads it meets and runs under the jumpers at the second.
    id: 'leapfrog',
    kinds: ['all-rounder', 'hazard'],
    style: 'stadium',
    music: 'stadium',      // playlist in public/music/playlist.json
    name: 'Leapfrog Stadium',
    blurb: 'The course crosses itself three times. Big ramps throw you over the traffic; come up short and you land in it.',
    halfWidth: 18,
    dryLapSeconds: 56,
    controlPoints: layout([80, -75.1], 0, [
      ['straight', 140], ['left', 240, 207.8], ['straight', 440], ['left', 240, 207.8], ['straight', 440],
      ['left', 240, 207.8], ['straight', 300],
    ]),
    obstacles: [],
    shortcuts: [],
    // One 40 units before each straight's first crossroads. Clean over it from about 60 units a second.
    ramps: [
      { route: 0, at: 0.2668, launch: 1.5 },
      { route: 0, at: 0.6008, launch: 1.5 },
      { route: 0, at: 0.9338, launch: 1.5 },
    ],
    hotZones: [],
    crust: [],
    look: STADIUM_LOOK,
  },

  {
    // The open course: a marked route across a wide basin, walled far out, with rough ground between.
    // Fast sweepers in the open, a tight canyon set piece, a hairpin through an old wreck field, two jumps,
    // a ravine shortcut that pays if you get it right, checkpoint gates, and a pit lane for fuel and repairs.
    id: 'basin',
    kinds: ['endurance', 'hazard'],
    style: 'open-course',
    music: 'desert',      // playlist in public/music/playlist.json
    name: 'Wreckers Grounds',
    blurb: 'Open course across a wide basin: follow the road, cut the corners at your peril. Pit lane, two jumps, the Rattler Ravine.',
    halfWidth: 24,
    laps: 4,
    dryLapSeconds: 64,
    controlPoints: [
      [0, -500], [200, -500], [400, -500], [600, -460], [770, -340], [860, -170], [875, 0], [870, 130],
      [840, 215], [770, 250], [738, 320], [770, 390], [850, 430],
      [905, 540], [840, 650], [690, 680], [560, 610], [470, 500], [300, 440], [50, 420],
      [-200, 440], [-480, 470], [-700, 430], [-820, 260], [-800, 60], [-680, -130], [-500, -330], [-350, -470], [-200, -500],
    ],
    // Walls either side [lap fraction, negative side, positive side]: far out in the open, close in at the Narrows.
    walls: [
      [0, 26, 34], [0.07, 26, 34], [0.11, 90, 60], [0.21, 90, 60], [0.25, 34, 34], [0.272, 17, 17], [0.345, 17, 17],
      [0.372, 85, 50], [0.47, 85, 50], [0.51, 40, 40], [0.61, 40, 40], [0.65, 85, 80], [0.84, 85, 80], [0.89, 50, 50], [0.95, 26, 34],
    ],
    // The marked course [lap fraction, sideways shift, half width]: weaving between the spires on the west plains.
    course: [[0, 0, 22], [0.775, 0, 22], [0.795, -21, 18], [0.82, 21, 18], [0.845, -21, 18], [0.87, 0, 22]],
    gates: [0.16, 0.395, 0.43, 0.505, 0.795, 0.82, 0.845, 0.9],
    // Spires: tall rocks [lap fraction, lateral, radius], some marking the course, most out on the rough.
    obstacles: [
      [0.125, -40, 5], [0.15, 30, 4], [0.165, -62, 6], [0.19, -32, 4], [0.205, 35, 5],
      [0.795, 3, 4], [0.82, -3, 4], [0.845, 3, 4], [0.70, -50, 6], [0.765, 60, 5], [0.82, -55, 7],
      [0.88, 32, 4], [0.92, -34, 5],
      // More out on the open ground, and one in the middle of the basin sweep to pick a side round.
      [0.10, -30, 4], [0.135, 27, 3.5], [0.145, 9, 3], [0.365, 32, 5], [0.49, -28, 4], [0.52, 29, 3.5],
      [0.64, -36, 5], [0.83, 44, 5], [0.87, -31, 4],
    ],
    // Old pod wrecks [lap fraction, lateral, radius]: low hulks, mostly round the outside of the Boneyard hairpin.
    wrecks: [
      [0.385, -36, 3.5], [0.40, -50, 4], [0.41, -31, 3.5], [0.42, -62, 4], [0.435, -40, 3.5], [0.45, -33, 3],
      [0.14, -32, 3.5], [0.56, -32, 3.5], [0.6, 30, 3.5], [0.72, -60, 3.5], [0.86, 32, 3.5],
      [0.485, 11, 3], [0.47, 30, 3.5], [0.66, 33, 3.5],
    ],
    shortcuts: [
      // The Rattler Ravine: a narrow slot across the inside of the west loop, with a jump over a rock fall.
      { name: 'Rattler Ravine', from: 0.62, to: 0.865, halfWidth: 14,
        // Flared on the main-course side where the ravine leaves the open ground, so a pod running wide there isn't caught on a corner.
        walls: [[0, 14, 14], [0.17, 14, 14], [0.24, 24, 14], [0.3, 24, 14], [0.36, 14, 14], [1, 14, 14]],
        via: [[-390, 438], [-465, 375], [-520, 255], [-560, 115], [-590, -25], [-608, -120]] },
    ],
    // The fault: a crack across the whole basin, crossed three times a lap (twice on the main course,
    // once in the Rattler Ravine). Only in the air: the organisers have laid ramps along its near edge
    // [lateral, half width], with gaps between, so you have to line up on one. span: the crack's width.
    faults: [
      { route: 0, at: 0.222, span: 20, ramps: [[-46, 5], [-20, 7], [0, 7], [20, 7], [46, 5]] },
      { route: 0, at: 0.555, span: 20, ramps: [[-46, 5], [-20, 7], [0, 7], [20, 7], [46, 5]] },
      { route: 1, at: 0.5, span: 20, ramps: [[0, 9]] },
    ],
    ramps: [],
    // Natural rock arches over the Narrows (scenery only).
    arches: [0.279],
    pit: { from: 0.93, to: 0.085, halfWidth: 8, via: [[-200, -546], [250, -546]], box: [0.45, 0.6], limiter: [0.25, 0.8] },
    hotZones: [],
    crust: [],
    look: {
      sky: 0xe9c9a0, fogNear: 220, fogFar: 800,
      hemiSky: 0xfff1dc, hemiGround: 0x9a6a40, hemiIntensity: 1.0, sunColor: 0xffe2b8, sunIntensity: 2.4,
      ground: { base: '#c89a6a', speckles: [['#a77a4f', 900, 1.6], ['#e0b88a', 500, 1.2], ['#8a5f3c', 160, 2.2]] },
      surface: { base: '#a8805a', streak: '#5a3a22', band: '#5b3b22', speckles: [['#7d5a3a', 700, 1.4], ['#c79f75', 400, 1.1]] },
      rough: { base: '#d2a878', speckles: [['#8a5f3c', 1600, 2.2], ['#efcc9c', 700, 1.8], ['#5c3e26', 500, 3.4]] },
      walls: 'canyon',
      wallLow: [0.62, 0.32, 0.19], wallHigh: [0.80, 0.46, 0.27], wallTop: [0.86, 0.62, 0.40],
      scenery: 'mesas', sceneryColor: 0xb8714a,
      rock: 0x8a5a3c,
      dust: [0.84, 0.69, 0.50],
    },
  },

  {
    // Three gentle bends and a long back straight, none of them slow: the whole lap is flat out, so the
    // only ways past are a tow, cooler engines or more fuel left for the afterburner.
    id: 'mirror',
    kinds: ['speed'],
    style: 'berms',
    music: 'flats',      // playlist in public/music/playlist.json
    name: 'Mirror Lake Oval',
    blurb: 'Five laps round a still lake, flat out all the way. Nobody gets away alone: tuck into a slipstream and time your pass.',
    halfWidth: 34,
    laps: 5,
    fuelLoad: 1.3,
    dryLapSeconds: 46,
    dryPower: 0.94,
    controlPoints: layout([-250, -420], 0, MIRROR_LEGS),
    obstacles: [],
    shortcuts: [],
    // Down the outside of the start straight: also the garage a career's test runs pull out of.
    pit: { from: 0.92, to: 0.09, halfWidth: 8, via: [[-455, -461], [-400, -472], [-100, -472], [-20, -468]], box: [0.33, 0.43], limiter: [0.22, 0.68], spare: true },
    ramps: [],
    hotZones: [],
    crust: [[0.14, 0.20], [0.52, 0.60], [0.84, 0.90]],
    look: { ...SALT_SPRINT_LOOK, sky: 0xbfdcec, fogNear: 450, fogFar: 1800, lake: { color: 0x9cc4d8, inset: 60 } },
  },

  {
    // The long haul: three long laps between the mesas on one tankful, no pits.
    id: 'mesa',
    kinds: ['long-haul'],
    style: 'canyon',
    music: 'desert',      // playlist in public/music/playlist.json
    name: 'Mesa Loop',
    blurb: 'Three long laps through mesa country on one load of fuel, with no pits. Flat out will not get you home.',
    halfWidth: 30,
    laps: 3,
    fuelLoad: 1.5,
    dryLapSeconds: 104,
    dryPower: 0.86,
    controlPoints: layout([-900, -900], 0, MESA_LEGS),
    // Two buttes standing in the middle of the road (pick a side), and pillars near the edges.
    obstacles: [
      [0.415, -3, 7], [0.874, 4, 7], [0.345, 15, 4], [0.36, -14, 3.5], [0.668, -13, 4], [0.745, 13, 3.5], [0.91, -16, 4],
    ],
    shortcuts: [
      // Straight on across the mouth of the first spur instead of up it and back: shorter, so it saves fuel too.
      { name: "Smuggler's Cut", from: 0.108, to: 0.25, halfWidth: 14, via: [[-13, -482], [73, -359], [144, -258], [187, -148], [175, -29]] },
    ],
    ramps: [
      { route: 0, at: 0.836, rubble: rubbleRows(30, -1) },
      { route: 0, at: 0.497, rubble: rubbleRows(30, 1) },
      { route: 1, at: 0.36, rubble: [[5, [-11, -6, -1, 4]], [6, [-8.5, -3.5, 1.5]]] },
    ],
    hotZones: [],
    crust: [],
    look: { ...DESERT_LOOK, fogNear: 300, fogFar: 1150, wideScenery: true },
  },

  {
    // Wide enough that the corners never matter much: the air is the test. Furnace vents blast across half
    // the road on the straights, each to its own rhythm, and the slag heat between them leaves little time to cool.
    id: 'smelter',
    kinds: ['heat'],
    style: 'canyon',
    music: 'foundry',      // playlist in public/music/playlist.json
    name: 'Smelter Ring',
    blurb: 'Round the old smelters, where furnace vents blast across the road. Watch the grates, and let the engines cool while you can.',
    halfWidth: 28,
    laps: 4,
    dryLapSeconds: 44,
    controlPoints: layout([-190, -520], 0, SMELTER_LEGS),
    obstacles: [],
    shortcuts: [],
    ramps: [],
    hotZones: [[0.13, 0.215], [0.31, 0.42], [0.545, 0.645], [0.79, 0.88]],
    heatMult: 1.5,
    // One on each longer run, across the side the racing line wants, with a good half of the road left beside it.
    vents: [
      { from: 0.168, to: 0.196, lo: -26, hi: 2, period: 6, on: 3, phase: 0 },
      { from: 0.256, to: 0.286, lo: -2, hi: 26, period: 5, on: 2.5, phase: 2 },
      { from: 0.472, to: 0.502, lo: -2, hi: 26, period: 7, on: 3.5, phase: 4 },
      { from: 0.712, to: 0.742, lo: -2, hi: 26, period: 6, on: 3, phase: 1.5 },
      { from: 0.838, to: 0.868, lo: -2, hi: 26, period: 5, on: 2.5, phase: 3.5 },
      { from: 0.05, to: 0.076, lo: -2, hi: 26, period: 7, on: 3, phase: 2 },
    ],
    crust: [],
    bridges: [0.12, 0.44, 0.69],
    look: FOUNDRY_LOOK,
  },

  {
    // Every hazard has a clean way past that costs a little time, so the race is how much of the pod you spend.
    id: 'rockfall',
    kinds: ['hazard'],
    style: 'canyon',
    music: 'desert',      // playlist in public/music/playlist.json
    name: 'Rockfall Pass',
    blurb: 'Loose cliffs, rock gardens on the racing line and rubble behind every jump. There is a clean way past each one, if you can spare the time.',
    halfWidth: 27,
    dryLapSeconds: 61,
    controlPoints: layout([-200, -560], 0, ROCKFALL_LEGS),
    obstacles: [[0.553, 17, 4], [0.94, -13, 4]],
    // Each lies across the racing line into a bend, with the outside half of the road clean.
    gardens: [
      { from: 0.072, to: 0.098, lo: 0, hi: 27 }, { from: 0.245, to: 0.268, lo: 0, hi: 27 },
      { from: 0.378, to: 0.405, lo: -1, hi: 27 }, { from: 0.722, to: 0.75, lo: 0, hi: 27 },
    ],
    rockfalls: [
      { at: 0.04, lateral: 10, radius: 4, period: 13, rest: 5, phase: 4 },
      { at: 0.16, lateral: 12, radius: 4.5, period: 13, rest: 5, phase: 0 }, { at: 0.18, lateral: -13, radius: 4, period: 9, rest: 4, phase: 6 },
      { at: 0.35, lateral: -9, radius: 4, period: 12, rest: 5, phase: 8 },
      { at: 0.894, lateral: 14, radius: 4.5, period: 10, rest: 4.5, phase: 5 }, { at: 0.914, lateral: -12, radius: 4, period: 12, rest: 5, phase: 0 },
    ],
    shortcuts: [],
    ramps: [
      { route: 0, at: 0.47, rubble: rubbleRows(27, 1) },
      { route: 0, at: 0.628, rubble: rubbleRows(27, -1) },
      { route: 0, at: 0.842, rubble: rubbleRows(27, 1) },
    ],
    hotZones: [],
    crust: [],
    look: DESERT_LOOK,
  },

  {
    // The long haul through the open: no walls to lean on, no pits, and every pod heavy with fuel at the start.
    id: 'badlands',
    kinds: ['long-haul', 'hazard'],
    style: 'open-course',
    music: 'desert',      // playlist in public/music/playlist.json
    name: 'Badlands Marathon',
    blurb: 'Four huge laps of open badlands on one load of fuel, with no pits. The ground wears the frame down, so what you save is what gets you home.',
    halfWidth: 28,
    laps: 4,
    fuelLoad: 2.5,
    dryLapSeconds: 120,
    dryPower: 0.86,
    controlPoints: layout([-300, -1100], 0, BADLANDS_LEGS),
    // Open ground nearly everywhere, closing in for the Notch, a gap in the cliffs under an arch.
    walls: [
      [0, 60, 60], [0.06, 80, 80], [0.28, 80, 80], [0.38, 80, 80], [0.45, 75, 75], [0.47, 30, 30], [0.492, 30, 30],
      [0.515, 75, 75], [0.7, 85, 85], [0.8, 80, 80], [0.95, 80, 80], [0.98, 60, 60],
    ],
    course: [[0, 0, 24]],
    gates: [0.03, 0.075, 0.153, 0.228, 0.293, 0.37, 0.452, 0.505, 0.585, 0.615, 0.7, 0.8, 0.863, 0.949],
    // Spires [lap fraction, lateral, radius]: three in the road to pick a side round, the rest out on the rough.
    obstacles: [
      [0.262, 2, 4], [0.549, -2, 4], [0.905, 3, 4],
      [0.05, 44, 5], [0.09, -40, 5], [0.145, 38, 4], [0.165, -50, 6], [0.2, 42, 5], [0.24, -46, 6], [0.3, 40, 5],
      [0.32, -38, 4], [0.36, 52, 6], [0.4, -44, 5], [0.44, 40, 4], [0.53, -40, 5], [0.565, 46, 6], [0.6, -36, 4],
      [0.65, 48, 5], [0.69, -52, 7], [0.725, 40, 4], [0.775, -42, 5], [0.81, 50, 6], [0.84, -38, 4], [0.88, 44, 5], [0.93, -46, 6], [0.965, 38, 4],
    ],
    wrecks: [
      [0.125, -36, 3.5], [0.21, 34, 3.5], [0.345, -36, 4], [0.425, 36, 3.5], [0.575, 34, 3.5], [0.635, -34, 3], [0.76, 38, 4], [0.855, 36, 3.5], [0.92, -34, 3.5],
    ],
    shortcuts: [],
    // The old river bed: a dry channel right across the plain, crossed twice a lap, only in the air.
    faults: [
      { route: 0, at: 0.108, span: 18, ramps: [[-48, 5], [-20, 8], [0, 8], [20, 8], [48, 5]] },
      { route: 0, at: 0.74, span: 18, ramps: [[-48, 5], [-20, 8], [0, 8], [20, 8], [48, 5]] },
    ],
    ramps: [],
    gardens: [
      { from: 0.182, to: 0.206, lo: -2, hi: 26 }, { from: 0.325, to: 0.348, lo: -2, hi: 26 },
      { from: 0.405, to: 0.428, lo: -26, hi: 2 }, { from: 0.652, to: 0.68, lo: -26, hi: 2 },
    ],
    rockfalls: [
      { at: 0.476, lateral: 9, radius: 4.5, period: 11, rest: 4.5, phase: 3 }, { at: 0.486, lateral: -9, radius: 4.5, period: 11, rest: 4.5, phase: 8.5 },
    ],
    arches: [0.481],
    hotZones: [],
    crust: [],
    look: BADLANDS_LOOK,
  },

  {
    // A day out: nothing to hit, nothing to jump and room for seven machines side by side. Three slow bends at the end of long
    // straights, so there is always somewhere to pass, and carrying weight costs more here than nearly anywhere.
    id: 'standby',
    kinds: ['all-rounder'],
    style: 'airfield',
    music: 'flats',      // playlist in public/music/playlist.json
    name: 'Standby Field',
    blurb: 'An old airfield, on standby for a sea that never came back. Long runways, three slow bends and room to pass at every one.',
    halfWidth: 34,
    laps: 4,
    dryLapSeconds: 34,
    controlPoints: layout([-130, -420], 0, STANDBY_LEGS),
    obstacles: [],
    shortcuts: [],
    ramps: [],
    hotZones: [],
    crust: [],
    runways: [{ from: 0.945, to: 0.125, number: 9 }, { from: 0.55, to: 0.69, number: 21 }],
    landmarks: [
      // What is left of the concrete: the apron by the start, and the old main runway right across the middle.
      { kind: 'slab', at: 0.05, side: 1, out: 52, long: 330, wide: 92 }, { kind: 'slab', at: 0.32, side: 1, out: 215, turn: 62, long: 400, wide: 46 },
      // Down the start straight: hangars and tents outside, parked airliners inside.
      { kind: 'hangar', at: 0.015, side: -1, out: 42, turn: 90, livery: 0 }, { kind: 'hangar', at: 0.032, side: -1, out: 42, turn: 90, livery: 1 }, { kind: 'hangar', at: 0.049, side: -1, out: 42, turn: 90, livery: 3 },
      { kind: 'tents', at: 0.08, side: -1, out: 14 }, { kind: 'tents', at: 0.975, side: -1, out: 14 },
      { kind: 'airliner', at: 0.02, side: 1, out: 52, turn: -115, livery: 0 }, { kind: 'airliner', at: 0.05, side: 1, out: 52, turn: -115, livery: 1 }, { kind: 'airliner', at: 0.08, side: 1, out: 52, turn: -115, livery: 2 },
      { kind: 'windsock', at: 0.155, side: -1, out: 18 },
      // Round the back: one that never got to its gate, and one that nearly did.
      { kind: 'airliner', at: 0.285, side: -1, out: 50, turn: 20, livery: 3 },
      { kind: 'airliner', at: 0.475, side: -1, out: 56, turn: 100, livery: 1 }, { kind: 'windsock', at: 0.43, side: -1, out: 16 },
      { kind: 'airliner', at: 0.62, side: -1, out: 52, turn: 160, livery: 0 },
      { kind: 'tower', at: 0.754, side: 1, out: 40, turn: 90 }, { kind: 'tents', at: 0.72, side: 1, out: 14 },
      { kind: 'hangar', at: 0.84, side: -1, out: 42, turn: 90, livery: 2 }, { kind: 'windsock', at: 0.905, side: -1, out: 18 },
    ],
    look: AIRFIELD_LOOK,
  },

  {
    // Quick bends in a rhythm, with a heavy braking zone at the harbour mouth, the dry dock and the last bend. The road is
    // wide because it has to be: on a narrower one nobody can get past.
    id: 'low-tide',
    kinds: ['technical'],
    style: 'harbour',
    music: 'flats',      // playlist in public/music/playlist.json
    name: 'Low Tide',
    blurb: 'The harbour the sea left ninety years ago. In between the stranded ferries, round the dry dock and flat out home along the old sea wall.',
    halfWidth: 40,
    laps: 4,
    dryLapSeconds: 56,
    controlPoints: layout([-400, -685], 0, LOW_TIDE_LEGS),
    obstacles: [],
    shortcuts: [],
    ramps: [],
    hotZones: [],
    crust: [],
    landmarks: [
      // The start is on the quayside: cranes and containers on the outside, boats on the mud inside.
      { kind: 'crane', at: 0.012, side: -1, out: 24, turn: 0, livery: 2 }, { kind: 'crane', at: 0.05, side: -1, out: 24, turn: 180, livery: 0 },
      { kind: 'containers', at: 0.031, side: -1, out: 22, rows: 3 }, { kind: 'containers', at: 0.072, side: -1, out: 24, rows: 4, livery: 2 }, { kind: 'containers', at: 0.985, side: -1, out: 24, rows: 4, livery: 1 },
      { kind: 'boat', at: 0.02, side: 1, out: 30, turn: 35, lean: 16, livery: 1 }, { kind: 'boat', at: 0.045, side: 1, out: 44, turn: -20, lean: -14, livery: 0 }, { kind: 'boat', at: 0.07, side: 1, out: 28, turn: 60, lean: 18, livery: 3 },
      // The harbour mouth, with the light that used to mark it, then the gap between the two ferries.
      { kind: 'lighthouse', at: 0.128, side: -1, out: 26 },
      { kind: 'ferry', at: 0.18, side: -1, out: 27, turn: 5, lean: 5, livery: 0 }, { kind: 'ferry', at: 0.186, side: 1, out: 27, turn: 185, lean: 6, livery: 1 },
      { kind: 'boat', at: 0.255, side: 1, out: 30, turn: 70, lean: 15, livery: 2 }, { kind: 'boat', at: 0.32, side: -1, out: 34, turn: -40, lean: -17, livery: 0 }, { kind: 'boat', at: 0.345, side: 1, out: 26, turn: 15, lean: 16, livery: 1 },
      // The dry dock: a ferry that never got her new paint, and the cranes that stood over her.
      { kind: 'slab', at: 0.427, side: -1, out: 62, turn: 90, long: 112, wide: 40 }, { kind: 'ferry', at: 0.427, side: -1, out: 62, turn: 90, livery: 2 }, { kind: 'crane', at: 0.408, side: -1, out: 30, turn: -60, livery: 2 }, { kind: 'crane', at: 0.45, side: -1, out: 46, turn: 60, livery: 1 },
      { kind: 'containers', at: 0.48, side: -1, out: 28, rows: 4 }, { kind: 'boat', at: 0.532, side: -1, out: 26, turn: 90, lean: 15, livery: 0 },
      // The sea wall, with what the last tide put down on both sides of it.
      { kind: 'seawall', at: 0.704, side: -1, out: 12, long: 1300 },
      { kind: 'boat', at: 0.6, side: 1, out: 30, turn: 30, lean: 16, livery: 2 }, { kind: 'ferry', at: 0.67, side: -1, out: 78, turn: 25, lean: 9, livery: 3 }, { kind: 'boat', at: 0.655, side: 1, out: 44, turn: -50, lean: -15, livery: 1 },
      { kind: 'ferry', at: 0.7, side: 1, out: 90, turn: 150, lean: -8, livery: 0 }, { kind: 'boat', at: 0.79, side: 1, out: 30, turn: 10, lean: 17, livery: 3 },
      { kind: 'lighthouse', at: 0.885, side: -1, out: 30 }, { kind: 'crane', at: 0.955, side: -1, out: 24, turn: 0, livery: 3 },
    ],
    look: HARBOUR_LOOK,
  },

  {
    // Nothing but slow bends, with only just time between them to get alongside. Wide enough for two lines through each, and
    // slow enough that leaning on somebody costs a dent and not the machine.
    id: 'proving',
    kinds: ['technical'],
    style: 'yard',
    music: 'foundry',      // playlist in public/music/playlist.json
    name: 'Proving Ground',
    blurb: "Where Garrison finds out what its tanks can take. Five slow bends, five short straights, and nobody gets through a lap without leaning on somebody.",
    halfWidth: 32,
    laps: 5,
    dryLapSeconds: 34,
    controlPoints: layout([-114, -374], 0, PROVING_LEGS),
    obstacles: [],
    shortcuts: [],
    ramps: [],
    hotZones: [],
    crust: [],
    landmarks: [
      // Past the tank sheds at the start, with a few on parade across the way.
      { kind: 'hangar', at: 0.02, side: -1, out: 42, turn: 90, livery: 3 }, { kind: 'hangar', at: 0.042, side: -1, out: 42, turn: 90, livery: 3 }, { kind: 'watchtower', at: 0.075, side: -1, out: 14 },
      { kind: 'slab', at: 0.045, side: 1, out: 40, long: 200, wide: 64 },
      ...[0.012, 0.028, 0.044, 0.06, 0.076].map((at) => ({ kind: 'tank', at, side: 1, out: 34, turn: -90 })),
      { kind: 'bunker', at: 0.152, side: -1, out: 24, turn: 45 },
      // The ranges down the east side.
      { kind: 'targets', at: 0.225, side: -1, out: 50, turn: 90, count: 5 }, { kind: 'tank', at: 0.225, side: 1, out: 44, turn: -90, aim: 8 }, { kind: 'targets', at: 0.29, side: -1, out: 50, turn: 90 },
      { kind: 'watchtower', at: 0.34, side: -1, out: 20 }, { kind: 'containers', at: 0.41, side: -1, out: 26, livery: 3 }, { kind: 'containers', at: 0.445, side: -1, out: 26, rows: 4, livery: 1 },
      { kind: 'bunker', at: 0.54, side: -1, out: 24, turn: 90 },
      // Tank Turn, round the one that never got any further.
      { kind: 'tank', at: 0.615, side: -1, out: 22, turn: -100, aim: 25 }, { kind: 'watchtower', at: 0.585, side: -1, out: 16 }, { kind: 'tank', at: 0.65, side: -1, out: 26, turn: 60, aim: -30 },
      // The long side, back past the depot.
      { kind: 'tents', at: 0.72, side: -1, out: 12 }, { kind: 'hangar', at: 0.78, side: -1, out: 42, turn: 90, livery: 3 }, { kind: 'hangar', at: 0.802, side: -1, out: 42, turn: 90, livery: 0 },
      { kind: 'bunker', at: 0.87, side: -1, out: 22, turn: 90 }, { kind: 'watchtower', at: 0.945, side: -1, out: 16 }, { kind: 'windsock', at: 0.985, side: -1, out: 16 },
    ],
    look: YARD_LOOK,
  },

  {
    // Quick and flowing: every bend is a breath and none of them a stop, so weight hardly matters and nobody has to strip
    // anything out to enjoy it.
    id: 'long-way',
    kinds: ['all-rounder'],
    style: 'road',
    music: 'desert',      // playlist in public/music/playlist.json
    name: 'The Long Way Home',
    blurb: 'The road from the chapel to the hotel, on a warm evening. There is a shorter one. Quick, flowing bends, and nothing to brake hard for.',
    halfWidth: 38,
    laps: 3,
    dryLapSeconds: 54,
    controlPoints: layout([-352, -718], 0, LONG_WAY_LEGS),
    obstacles: [],
    shortcuts: [],
    ramps: [],
    hotZones: [],
    crust: [],
    landmarks: [
      { kind: 'cypresses', at: 0.04, side: -1, out: 12, count: 18 }, { kind: 'cypresses', at: 0.04, side: 1, out: 12, count: 18 },
      { kind: 'tents', at: 0.985, side: -1, out: 14 }, { kind: 'villa', at: 0.1, side: -1, out: 30, turn: 40, livery: 0 },
      { kind: 'villa', at: 0.135, side: 1, out: 26, turn: 20, livery: 1 }, { kind: 'cypresses', at: 0.15, side: -1, out: 14, count: 10 }, { kind: 'villa', at: 0.2, side: 1, out: 30, turn: 80, livery: 2 },
      // The chapel stands on the outside of its bend, so you see it all the way up the road to it.
      { kind: 'chapel', at: 0.289, side: -1, out: 36, turn: 180 }, { kind: 'cypresses', at: 0.24, side: -1, out: 13, count: 7 }, { kind: 'cypresses', at: 0.345, side: -1, out: 13, count: 9 },
      { kind: 'villa', at: 0.37, side: 1, out: 28, turn: -15, livery: 3 }, { kind: 'villa', at: 0.41, side: 1, out: 30, turn: 60, livery: 1 },
      // And so does the hotel.
      { kind: 'hotel', at: 0.498, side: -1, out: 42, turn: 90 }, { kind: 'cypresses', at: 0.448, side: -1, out: 13, count: 6 }, { kind: 'cypresses', at: 0.56, side: -1, out: 13, count: 14 },
      { kind: 'villa', at: 0.585, side: 1, out: 30, turn: 10, livery: 0 }, { kind: 'villa', at: 0.636, side: -1, out: 30, turn: 10, livery: 2 },
      // The long road back, an avenue at first and then open country.
      { kind: 'cypresses', at: 0.715, side: -1, out: 12, count: 24 }, { kind: 'cypresses', at: 0.715, side: 1, out: 12, count: 24 },
      { kind: 'villa', at: 0.8, side: 1, out: 34, turn: -25, livery: 1 }, { kind: 'villa', at: 0.835, side: -1, out: 30, turn: 15, livery: 3 }, { kind: 'cypresses', at: 0.875, side: -1, out: 14, count: 8 },
      { kind: 'villa', at: 0.93, side: -1, out: 32, turn: 90, livery: 0 },
    ],
    look: EVENING_LOOK,
  },

  {
    // The stewards' own circuit: every size of bend there is, on a road just wide enough, with mown grass outside it instead
    // of a wall. Running wide costs time and not the machine, so it is all about being exact.
    id: 'plinth',
    kinds: ['technical'],
    style: 'stadium',
    music: 'stadium',      // playlist in public/music/playlist.json
    name: 'Plinth Park',
    blurb: 'The stewards laid it out themselves, with every size of bend and grass to run wide on. The first Redline Special looks down on the last one.',
    halfWidth: 40,
    laps: 4,
    dryLapSeconds: 53,
    controlPoints: layout([-301, -353], 0, PLINTH_LEGS),
    walls: [[0, 40, 40], [0.06, 40, 40], [0.1, 54, 54], [0.9, 54, 54], [0.95, 40, 40]],
    course: [[0, 0, 32]],
    obstacles: [],
    shortcuts: [],
    ramps: [],
    hotZones: [],
    crust: [],
    landmarks: [
      { kind: 'flags', at: 0.03, side: -1, out: 30, count: 12 }, { kind: 'flags', at: 0.985, side: -1, out: 30, count: 8 },
      { kind: 'cypresses', at: 0.235, side: -1, out: 34, count: 12 }, { kind: 'flags', at: 0.41, side: -1, out: 34, count: 6 },
      { kind: 'cypresses', at: 0.55, side: -1, out: 34, count: 20 }, { kind: 'cypresses', at: 0.82, side: -1, out: 34, count: 20 },
      { kind: 'villa', at: 0.29, side: -1, out: 48, turn: 30, livery: 1 }, { kind: 'chapel', at: 0.68, side: -1, out: 60, turn: 160 },
      // The last bend goes round it, so it is in front of you all the way down the long straight.
      { kind: 'plinth', at: 0.922, side: -1, out: 40, turn: 180 }, { kind: 'flags', at: 0.955, side: -1, out: 32, count: 5 },
    ],
    look: PARK_LOOK,
  },

  {
    // Vellani's test track. The brothers weren't speaking, so each designed half: long sweeps up to the far end, then one
    // tight bend after another all the way home.
    id: 'brothers',
    kinds: ['technical', 'speed'],
    style: 'road',
    music: 'desert',      // playlist in public/music/playlist.json
    name: 'The Brothers',
    blurb: "Vellani's test track. The brothers weren't speaking, so they built half each. One never lets you lift, the other never lets you settle.",
    halfWidth: 32,
    laps: 3,
    dryLapSeconds: 62,
    controlPoints: layout([-443, -676], 0, BROTHERS_LEGS),
    obstacles: [],
    shortcuts: [],
    ramps: [],
    hotZones: [],
    crust: [],
    landmarks: [
      { kind: 'works', at: 0.03, side: -1, out: 32, turn: 0, livery: 0 }, { kind: 'flags', at: 0.065, side: -1, out: 14, count: 6 }, { kind: 'billboard', at: 0.99, side: -1, out: 20, turn: -120, livery: 0 },
      { kind: 'cypresses', at: 0.19, side: -1, out: 14, count: 14 }, { kind: 'villa', at: 0.24, side: 1, out: 40, turn: 15, livery: 0 }, { kind: 'cypresses', at: 0.29, side: -1, out: 14, count: 10 },
      { kind: 'villa', at: 0.36, side: -1, out: 44, turn: 90, livery: 2 }, { kind: 'cypresses', at: 0.44, side: -1, out: 14, count: 16 },
      // Where one brother's half ends and the other's begins.
      { kind: 'brothers', at: 0.5, side: -1, out: 28, turn: 45 }, { kind: 'flags', at: 0.525, side: -1, out: 14, count: 5 },
      { kind: 'billboard', at: 0.556, side: 1, out: 26, turn: 100, livery: 2 }, { kind: 'windsock', at: 0.585, side: -1, out: 18 }, { kind: 'billboard', at: 0.618, side: -1, out: 26, turn: -100, livery: 1 },
      { kind: 'works', at: 0.725, side: -1, out: 44, turn: 0, livery: 1 }, { kind: 'cypresses', at: 0.8, side: -1, out: 14, count: 18 }, { kind: 'villa', at: 0.87, side: 1, out: 40, turn: -10, livery: 1 }, { kind: 'cypresses', at: 0.895, side: 1, out: 14, count: 8 },
      { kind: 'tents', at: 0.945, side: -1, out: 20 },
    ],
    look: VELLANI_LOOK,
  },

  {
    // Across the farm where it all started. Two ramps down the long field, and a way through the barn that is shorter than the
    // road round it and a good deal narrower.
    id: 'tully',
    kinds: ['all-rounder', 'hazard'],
    style: 'road',
    music: 'desert',      // playlist in public/music/playlist.json
    name: "Tully's Yard",
    blurb: 'Three laps of the farm where it all started. Two jumps down the long field, and a short cut through the barn, if the doors are wide enough.',
    halfWidth: 40,
    laps: 3,
    dryLapSeconds: 53,
    controlPoints: layout([-412, -542], 0, TULLY_LEGS),
    obstacles: [],
    shortcuts: [
      { name: 'Through the Barn', from: 0.475, to: 0.635, halfWidth: 16, covered: true, via: [[496, 328], [442, 385], [383, 415], [316, 426], [236, 414]] },
    ],
    ramps: [
      { route: 0, at: 0.7, rubble: rubbleRows(40, 1) },
      { route: 0, at: 0.82, rubble: rubbleRows(40, -1) },
    ],
    hotZones: [],
    crust: [],
    landmarks: [
      { kind: 'barn', at: 0.02, side: -1, out: 32, turn: 90, livery: 0 }, { kind: 'silo', at: 0.036, side: -1, out: 22 }, { kind: 'tractor', at: 0.055, side: -1, out: 16, turn: 25 }, { kind: 'tents', at: 0.08, side: -1, out: 14 },
      { kind: 'windpump', at: 0.12, side: 1, out: 26, turn: 180 }, { kind: 'bales', at: 0.05, side: 1, out: 40 }, { kind: 'villa', at: 0.165, side: -1, out: 32, turn: 60, livery: 1 },
      { kind: 'bales', at: 0.225, side: -1, out: 26 }, { kind: 'tractor', at: 0.27, side: -1, out: 24, turn: 200, livery: 0 }, { kind: 'bales', at: 0.325, side: -1, out: 28, count: 5 },
      { kind: 'windpump', at: 0.388, side: -1, out: 26, turn: 180 }, { kind: 'silo', at: 0.45, side: 1, out: 26 },
      { kind: 'barn', at: 0.52, side: -1, out: 36, turn: 90, livery: 1 }, { kind: 'bales', at: 0.585, side: -1, out: 30, count: 6 },
      { kind: 'poles', at: 0.75, side: -1, out: 22, count: 14 }, { kind: 'bales', at: 0.69, side: 1, out: 34 }, { kind: 'tractor', at: 0.745, side: 1, out: 26, turn: 160, livery: 2 }, { kind: 'bales', at: 0.8, side: 1, out: 44, count: 9 },
      { kind: 'windpump', at: 0.87, side: 1, out: 28 }, { kind: 'barn', at: 0.92, side: -1, out: 40, turn: 90, livery: 0 }, { kind: 'silo', at: 0.965, side: -1, out: 24 },
    ],
    look: FARM_LOOK,
  },

  {
    // The long one: over six minutes on the old highway, much of it flat out. Nobody gets round on one tank, so when to come in
    // is half the race.
    id: 'meridian',
    kinds: ['endurance', 'speed'],
    style: 'road',
    music: 'flats',      // playlist in public/music/playlist.json
    name: 'The Meridian Road',
    blurb: 'Four long laps of the old state highway, where the Meridian lost to a farm truck. Nobody does it on one tank, so choose when to stop.',
    halfWidth: 38,
    laps: 4,
    fuelLoad: 1.75,
    dryLapSeconds: 100,
    dryPower: 0.88,
    controlPoints: layout([-690, -837], 0, MERIDIAN_LEGS),
    obstacles: [],
    shortcuts: [],
    // Down the outside of the start straight. The lane leaves gently: a machine at speed that is asked to turn in sharply misses it.
    pit: { from: 0.9428, to: 0.055, halfWidth: 9, via: [[-980, -884], [-920, -894], [-790, -895], [-440, -895], [-380, -887]], box: [0.42, 0.55], limiter: [0.24, 0.78] },
    ramps: [],
    hotZones: [],
    crust: [],
    landmarks: [
      { kind: 'station', at: 0.075, side: -1, out: 40, turn: 180, livery: 0 }, { kind: 'billboard', at: 0.068, side: 1, out: 22, turn: 160, livery: 1 },
      { kind: 'poles', at: 0.245, side: -1, out: 20, count: 26 }, { kind: 'billboard', at: 0.2, side: 1, out: 24, turn: 200, livery: 2 }, { kind: 'windpump', at: 0.27, side: 1, out: 60 }, { kind: 'billboard', at: 0.305, side: -1, out: 40, turn: 160, livery: 0 },
      { kind: 'station', at: 0.36, side: -1, out: 40, turn: 180, livery: 2 }, { kind: 'poles', at: 0.44, side: -1, out: 20, count: 28 }, { kind: 'barn', at: 0.41, side: 1, out: 90, turn: 30, livery: 1 }, { kind: 'villa', at: 0.47, side: 1, out: 60, turn: 5, livery: 3 }, { kind: 'billboard', at: 0.505, side: 1, out: 24, turn: 200, livery: 3 },
      { kind: 'silo', at: 0.565, side: -1, out: 50 }, { kind: 'poles', at: 0.59, side: 1, out: 20, count: 12 }, { kind: 'billboard', at: 0.62, side: -1, out: 24, turn: 160, livery: 2 },
      // Where the Meridian lost.
      { kind: 'truck', at: 0.672, side: -1, out: 28 }, { kind: 'flags', at: 0.685, side: -1, out: 20, count: 5 },
      { kind: 'windpump', at: 0.75, side: -1, out: 34 }, { kind: 'poles', at: 0.82, side: -1, out: 20, count: 18 }, { kind: 'station', at: 0.8, side: 1, out: 44, livery: 3 }, { kind: 'billboard', at: 0.855, side: 1, out: 24, turn: 200, livery: 0 },
    ],
    look: HIGHWAY_LOOK,
  },

  {
    // The Sprint: a long run down the lake bed, a lane each, with a few gentle kinks where the course
    // follows the firm salt. Flat out the whole way, if the engines and the fuel will stand it.
    id: 'salt-mile',
    kinds: ['sprint'],
    style: 'point-to-point',
    music: 'flats',      // playlist in public/music/playlist.json
    name: 'Salt Flat Bolt',
    blurb: 'Point to point down the lake bed, six abreast. A few gentle kinks, a speed trap at the finish.',
    open: true,
    laps: 1,
    startAt: 120,
    runOff: 450,
    halfWidth: 34,
    lanes: 6,
    grid: [[-6, -28.3], [-6, -17], [-6, -5.7], [-6, 5.7], [-6, 17], [-6, 28.3]],
    fuelLoad: 0.6,
    dryLapSeconds: 49,
    dryPower: 1,
    controlPoints: [
      [-2500, 0], [-2300, 0], [-1900, 0], [-1450, 25], [-1000, 90], [-550, 120], [-100, 80],
      [350, -10], [800, -70], [1250, -60], [1700, 10], [2150, 40], [2500, 30], [2700, 30],
    ],
    obstacles: [],
    shortcuts: [],
    ramps: [],
    hotZones: [],
    crust: [[0.18, 0.24], [0.47, 0.52], [0.70, 0.74]],
    look: SALT_SPRINT_LOOK,
  },

  {
    // The shortest race there is: dead straight, no steering to speak of. Get off the line, then hold the
    // afterburner on as long as the engines will take it.
    id: 'salt-dash',
    kinds: ['sprint'],
    style: 'point-to-point',
    music: 'flats',      // playlist in public/music/playlist.json
    name: 'Salt Dash',
    blurb: 'Dead straight and over in seconds. It is all launch and red line: how long dare you hold the afterburner?',
    open: true,
    laps: 1,
    startAt: 120,
    runOff: 500,
    halfWidth: 34,
    lanes: 6,
    grid: [[-6, -28.3], [-6, -17], [-6, -5.7], [-6, 5.7], [-6, 17], [-6, 28.3]],
    fuelLoad: 0.4,
    dryLapSeconds: 20,
    dryPower: 1,
    controlPoints: layout([-1210, 0], 0, [['straight', 2420]], { open: true }),
    obstacles: [],
    shortcuts: [],
    ramps: [],
    hotZones: [],
    crust: [[0.22, 0.32], [0.5, 0.58]],
    look: SALT_SPRINT_LOOK,
  },

  {
    // A sprint for road machines: half a minute from the suburbs to the office, six abreast. The bends are gentle, but there is
    // one at every place somebody would like to go past.
    id: 'commuter-dash',
    kinds: ['sprint'],
    style: 'point-to-point',
    music: 'stadium',      // playlist in public/music/playlist.json
    name: 'Commuter Dash',
    blurb: 'From the suburbs to the office in half a minute, six abreast, against everybody else who is late.',
    open: true,
    laps: 1,
    startAt: 120,
    runOff: 400,
    halfWidth: 30,
    grid: [[-6, -25], [-6, -15], [-6, -5], [-6, 5], [-6, 15], [-6, 25]],
    fuelLoad: 0.4,
    dryLapSeconds: 32,
    dryPower: 1,
    controlPoints: layout([-1540, -178], 0, [
      ['straight', 500], ['left', 35, 200], ['straight', 300], ['right', 70, 120], ['straight', 280], ['left', 60, 130], ['straight', 420],
      ['right', 40, 220], ['straight', 300], ['left', 30, 260], ['straight', 800],
    ], { open: true }),
    obstacles: [],
    shortcuts: [],
    ramps: [],
    hotZones: [],
    crust: [],
    landmarks: [
      // Leaving home,
      ...[0.03, 0.055, 0.08, 0.105, 0.13].flatMap((at, k) => [{ kind: 'villa', at, side: -1, out: 26, turn: 0, livery: k }, { kind: 'villa', at: at + 0.012, side: 1, out: 26, turn: 180, livery: k + 1 }]),
      { kind: 'cypresses', at: 0.21, side: -1, out: 12, count: 10 }, { kind: 'chapel', at: 0.3, side: 1, out: 46, turn: 200 }, { kind: 'billboard', at: 0.265, side: -1, out: 22, turn: 160, livery: 0 },
      { kind: 'villa', at: 0.345, side: 1, out: 26, turn: 180, livery: 2 }, { kind: 'villa', at: 0.36, side: -1, out: 28, turn: 0, livery: 3 }, { kind: 'station', at: 0.405, side: 1, out: 40, livery: 1 },
      { kind: 'billboard', at: 0.45, side: -1, out: 24, turn: 160, livery: 2 }, { kind: 'cypresses', at: 0.515, side: -1, out: 12, count: 12 }, { kind: 'billboard', at: 0.55, side: 1, out: 22, turn: 200, livery: 1 },
      // and into town.
      ...[0.64, 0.68, 0.72, 0.76, 0.8, 0.84, 0.88].flatMap((at, k) => [{ kind: 'offices', at, side: -1, out: 30, high: 6 + (k * 5) % 8, livery: k }, { kind: 'offices', at: at + 0.018, side: 1, out: 32, high: 7 + (k * 3) % 9, livery: k + 2 }]),
      { kind: 'offices', at: 0.94, side: -1, out: 34, high: 17, livery: 0 }, { kind: 'flags', at: 0.93, side: 1, out: 16, count: 8 },
    ],
    look: MORNING_LOOK,
  },

  {
    // A sprint down a canyon that bends. No lanes: once off the line everyone wants the same racing line.
    id: 'canyon-dash',
    kinds: ['sprint', 'technical'],
    style: 'point-to-point',
    music: 'desert',      // playlist in public/music/playlist.json
    name: 'Canyon Dash',
    blurb: 'Six abreast into a canyon that bends. Flat out is too fast for the kinks: you have to lift, but when?',
    open: true,
    laps: 1,
    startAt: 120,
    runOff: 450,
    halfWidth: 22,
    // Wider at the start, so that six pods fit side by side, and closing in before the first bend.
    walls: [[0, 29, 29], [0.07, 29, 29], [0.11, 22, 22], [1, 22, 22]],
    grid: [[-6, -23.75], [-6, -14.25], [-6, -4.75], [-6, 4.75], [-6, 14.25], [-6, 23.75]],
    fuelLoad: 0.5,
    dryLapSeconds: 44,
    dryPower: 1,
    controlPoints: layout([-1500, 0], 0, [
      ['straight', 460], ['right', 60, 85], ['straight', 60], ['left', 60, 85], ['straight', 400], ['left', 80, 75], ['straight', 220],
      ['right', 95, 85], ['straight', 420], ['left', 55, 75], ['straight', 50], ['right', 110, 75], ['straight', 50], ['left', 55, 75],
      ['straight', 460], ['right', 70, 85], ['straight', 120], ['left', 55, 85], ['straight', 900],
    ], { open: true }),
    obstacles: [],
    shortcuts: [],
    ramps: [],
    hotZones: [],
    crust: [],
    look: DESERT_LOOK,
  },

  {
    // Fast sweepers across the slag fields. The left and right turns add up to the same, so no lane is shorter.
    id: 'slag-run',
    kinds: ['sprint', 'heat'],
    style: 'point-to-point',
    music: 'foundry',      // playlist in public/music/playlist.json
    name: 'Slag Run',
    blurb: 'Point to point across the slag fields. The air is hot enough to cook your engines: use the cool gaps.',
    open: true,
    laps: 1,
    startAt: 120,
    runOff: 450,
    halfWidth: 30,
    lanes: 6,
    grid: [[-6, -25], [-6, -15], [-6, -5], [-6, 5], [-6, 15], [-6, 25]],
    fuelLoad: 0.5,
    dryLapSeconds: 43,
    dryPower: 1,
    controlPoints: layout([-2250, 0], 0, [
      ['straight', 620], ['right', 30, 400], ['straight', 650], ['left', 45, 350], ['straight', 650], ['right', 40, 350],
      ['straight', 650], ['left', 25, 400], ['straight', 1100],
    ], { open: true }),
    obstacles: [],
    shortcuts: [],
    ramps: [],
    hotZones: [[0.15, 0.32], [0.41, 0.58], [0.66, 0.83]],
    heatMult: 1.4,
    crust: [],
    bridges: [0.365, 0.62],
    look: FOUNDRY_LOOK,
  },
];

/** The entries of a turned track's list, without those at these lap fractions. */
const without = (list, ...fractions) => list.filter(([f]) => !fractions.some((x) => Math.abs(f - x) < 0.002));
/** A ramp moved to somewhere else along its route. */
const moved = (ramp, at) => ({ ...ramp, at, back: 0 });

/**
 * Tracks run the other way round (reverse.js), each a track in its own right with its own name, times and records.
 * reverseOf is the track it was made from. Only those that are a different race that way are here:
 *   The two stadiums are symmetrical, so backwards they are the same laps in a mirror
 *   Mirror Lake is flat out either way round
 *   Salt Dash is a straight line, and Salt Flat Bolt and the Slag Run have the same few gentle bends from either end
 *
 * What had to change on the ground is given with each: a jump that would now land in a bend, a rock on the new way out of one.
 */
TRACKS.push(...[
  reversed(trackDef('desert'), {
    id: 'gully', name: 'Gully Grounds', dryLapSeconds: 45,
    blurb: 'Up the canyon instead of down it. The Gully is now a climb out of a long bend, and the first jump comes before you have settled in.',
  }, (t) => ({
    // The far jump moved up the straight, so that pods are down before the long bend round to the Gully, and no pillar where the first one lands.
    ramps: t.ramps.map((r, i) => (i === 0 ? moved(r, 0.508) : r)),
    obstacles: without(t.obstacles, 0.14),
  })),
  reversed(trackDef('foundry'), {
    id: 'tailings', name: 'Tailings Grounds', dryLapSeconds: 49,
    blurb: 'The foundry gorge from the tailings end. A jump down the opening straight, slag pools in the middle of the lap, and the old mine tunnel to skip the last of the twists.',
  }, (t) => ({
    // Both jumps moved back up their straights, and the pillar on the way out of the bends after the first one is gone.
    ramps: t.ramps.map((r, i) => moved(r, [0.502, 0.086][i])),
    obstacles: without(t.obstacles, 0.215),
  })),
  reversed(trackDef('flats'), {
    id: 'crustbreak', name: 'Crustbreak Grounds', dryLapSeconds: 64,
    blurb: 'Round the lake bed against the wind. The pressure ridge comes at full speed, and the Crust Cut is right after it.',
  }),
  reversed(trackDef('basin'), {
    id: 'rattler', name: 'Rattler Grounds', dryLapSeconds: 62,
    blurb: 'Open course, ravine first: go for the Rattler while the field is still bunched up, then find a ramp over the fault. Pit lane at the end of the lap.',
  }, (t) => ({
    // The weave between the spires crossed the mouth of the ravine, so it is a plain run here, without the three spires in it.
    course: [[0, 0, 22]],
    obstacles: without(t.obstacles, 0.155, 0.205).filter(([f, lateral]) => !(Math.abs(f - 0.18) < 0.002 && lateral === 3))
      // One that stood at the edge of the way out of the jump, moved back from it.
      .map(([f, lateral, radius]) => (Math.abs(f - 0.51) < 0.002 ? [f, 38, radius] : [f, lateral, radius])),
    wrecks: without(t.wrecks, 0.14),
    // The ravine has a mouth of its own at this end, that peels off along the course instead of turning sharply out of it.
    shortcuts: t.shortcuts.map((s) => ({ ...s, from: 0.0973, via: [[-532, -282], [-566, -212], [-588, -125], ...s.via.slice(1)],
      walls: [[0, 14, 14], [0.16, 14, 16], [0.24, 14, 26], [0.36, 14, 26], [0.44, 14, 14], [0.58, 14, 14], [0.66, 14, 20], [0.74, 14, 20], [0.8, 14, 14], [1, 14, 14]] })),
    // The same crack in the ground, but further along a longer ravine.
    faults: t.faults.map((f) => (f.route ? { ...f, at: 0.5585, back: 0 } : f)),
  })),
  reversed(trackDef('mesa'), {
    id: 'smugglers', name: "Smuggler's Grounds", dryLapSeconds: 104,
    blurb: "Three long laps home through mesa country on one load of fuel. The Smuggler's Cut is at the end of the lap now, when you know if you need it.",
  }),
  reversed(trackDef('smelter'), {
    id: 'backdraft', name: 'Backdraft Grounds', dryLapSeconds: 44,
    blurb: 'The old smelters from the far side. The hot stretches come in a new order, and the furnace vents wait past bends you have to learn again.',
  }),
  reversed(trackDef('rockfall'), {
    id: 'landslide', name: 'Landslide Grounds', dryLapSeconds: 60,
    blurb: 'Back down the pass: falling rock first, a jump straight after it, and rock gardens where you want to run wide out of the bends.',
  }),
  reversed(trackDef('badlands'), {
    id: 'dry-river', name: 'Dry River Grounds', dryLapSeconds: 119,
    blurb: 'Four huge laps of the badlands from the other side, on one load of fuel. The last jump over the river bed is close to the line, when you have the least left to give.',
  }),
  reversed(trackDef('canyon-dash'), {
    id: 'switchback', name: 'Switchback Dash', dryLapSeconds: 46,
    blurb: 'Six abreast down a long straight, then a canyon that hardly stops bending until the line is in sight. Get there first.',
    // Wide where the grid is, which is at the other end now.
    walls: [[0, 29, 29], [0.07, 29, 29], [0.11, 22, 22], [1, 22, 22]],
  }, (t) => ({
    // The last straight runs on past where the grid used to be, so that the finish isn't in the last bend.
    controlPoints: [...t.controlPoints, [-1600, 0], [-1700, 0], [-1800, 0]],
  })),
]);

/**
 * The flying school: where the flying lesson and its first race are (client/flightLesson.js). Wide and smooth, with a long
 * straight, bends both ways and nothing to hit. It is not one of the TRACKS, so no menu, cup or season has it.
 */
export const SCHOOL_TRACK = {
  id: 'school',
  kinds: ['all-rounder'],
  style: 'berms',
  music: 'desert',      // playlist in public/music/playlist.json
  name: 'Flying School',
  blurb: 'A wide, easy course to learn on.',
  halfWidth: 32,
  laps: 2,
  dryLapSeconds: 40,
  controlPoints: layout([0, -330], 0, [
    ['straight', 480], ['left', 90, 190], ['straight', 160], ['left', 100, 190], ['straight', 225.3], ['right', 70, 200],
    ['straight', 120], ['left', 150, 170], ['straight', 423.9], ['left', 90, 190], ['straight', 170],
  ]),
  obstacles: [],
  shortcuts: [],
  ramps: [],
  hotZones: [],
  crust: [],
  look: { ...DESERT_LOOK, walls: 'berm', fogNear: 320, fogFar: 1200 },
};

export const DEFAULT_TRACK = 'desert';
/** Is this a sprint (point to point, one run) rather than a circuit? */
export const isSprint = (def) => !!def?.kinds?.includes('sprint');
/** A track's tags in words, e.g. 'Technical + Heat · Canyon', and the track it is the reverse of. */
export const trackTags = (def) => `${def.kinds.map((k) => KINDS[k]).join(' + ')} · ${STYLES[def.style]}${def.reverseOf ? ` · ${trackDef(def.reverseOf).name} reversed` : ''}`;
export function trackDef(id) { return TRACKS.find((t) => t.id === id) ?? (id === SCHOOL_TRACK.id ? SCHOOL_TRACK : null) ?? TRACKS.find((t) => t.id === DEFAULT_TRACK); }
/** What a race there for ranking points is called: the Foundry Trial, at the Foundry Grounds. Add a new kind of place here, or its trial has the whole name. */
export const trialName = (def) => `${def.name.replace(/^The /, '').replace(/ (Grounds|Stadium|Oval|Loop|Ring|Pass|Marathon|Field|Park|Yard|Road)$/, '')} Trial`;
export const isTrackId = (id) => TRACKS.some((t) => t.id === id);
