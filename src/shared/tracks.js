/**
 * The tracks. Each one is plain data: track.js builds the centrelines, walls, ramps and rocks from it,
 * and the client's scene.js dresses it with the look described under `look`.
 *
 *   id, name, blurb        what the menus show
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
 *   hotZones               stretches of the main track [from, to] (lap fractions) where the air is so hot the
 *                          engines heat up faster (heatMult). Only changes heat, never handling
 *   crust                  stretches [from, to] of cracked salt crust: pods kick up spray there (visual only)
 *   look                   colours and set dressing for the client (see scene.js)
 *
 * Sprints (kind: 'sprint') are point-to-point instead of a circuit, for the Sprint race type:
 *   open                   the centreline runs from the first control point to the last, it doesn't loop
 *   laps                   1: a sprint is one run from the start line to the finish line
 *   startAt                distance from the start of the centreline to the start line (the grid is behind it)
 *   runOff                 distance past the finish line to stop in, before the barrier at the end
 *   grid                   starting places [samples behind the line, lateral offset], one per pod, all abreast
 *   lanes                  lane markings painted down the road (visual only, nobody has to keep to them)
 *   fuelLoad               fraction of a full tank everyone starts with (fuel is weight, and the sprint is short)
 *   dryLapSeconds          here: rough time from start to finish without afterburner
 *   dryPower               average revs for the fuel estimate: 1, flat out all the way (circuits use DRY_CRUISE_POWER)
 *   The finish line is the speed trap: every pod's speed across it is recorded (race.js).
 *
 * A track may cross itself (the stadium tracks). track.js finds the crossroads, and the road stays open
 * across them: no walls, and pods can drive straight over. Ramps just before one let pods jump it.
 */

/** Rubble rows that leave the left side open; mirror the laterals to leave the right side open. */
const RUBBLE_LEFT_OPEN = [[5, [-5.5, 0, 5.5, 11]], [6, [-7, -2.5, 3, 8.5]]];
const mirror = (rows) => rows.map(([ahead, lats]) => [ahead, lats.map((l) => -l)]);

/**
 * Control points for a track laid out like a purpose-built circuit: straights and constant-radius bends.
 * start: [x, z], heading: degrees (0 = +x, 90 = +z). legs: ['straight', length] or
 * ['left' | 'right', degrees, radius]. Points come every 30 units or so; the last leg should end back at start.
 */
function layout(start, heading, legs) {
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

export const TRACKS = [
  {
    id: 'desert',
    music: 'desert',      // playlist in public/music/playlist.json
    name: 'Desert Canyon',
    blurb: 'Sandstone canyon with rock pillars, two jumps and the Gully shortcut.',
    halfWidth: 18,
    dryLapSeconds: 54,
    controlPoints: [
      [0, -300], [250, -320], [420, -220], [430, -40], [300, 40], [260, 160],
      [380, 280], [300, 400], [80, 380], [-60, 250], [-200, 320], [-380, 260],
      [-420, 60], [-300, -80], [-380, -220], [-220, -320],
    ],
    obstacles: [
      [0.12, -7, 3.5], [0.20, 8, 3.0], [0.33, 0, 4.0],
      [0.52, 6, 3.5], [0.63, -4, 3.0], [0.75, 9, 4.0], [0.86, -8, 3.2],
    ],
    shortcuts: [
      { name: 'Gully', from: 0.18, to: 0.372, halfWidth: 10, via: [[462, -40], [490, 20], [468, 90], [492, 160], [452, 236]] },
    ],
    ramps: [
      { route: 0, at: 0.445, rubble: mirror(RUBBLE_LEFT_OPEN) },
      { route: 0, at: 0.895, rubble: RUBBLE_LEFT_OPEN },
      { route: 1, at: 0.63, rubble: [[5, [-7.5, -3, 1.5]], [6, [-5.5, -1]]] },
    ],
    hotZones: [],
    crust: [],
    look: {
      sky: 0xe9c9a0, fogNear: 260, fogFar: 950,
      hemiSky: 0xfff1dc, hemiGround: 0x9a6a40, hemiIntensity: 1.0, sunColor: 0xffe2b8, sunIntensity: 2.4,
      ground: { base: '#c89a6a', speckles: [['#a77a4f', 900, 1.6], ['#e0b88a', 500, 1.2], ['#8a5f3c', 160, 2.2]] },
      surface: { base: '#a8805a', streak: '#5a3a22', band: '#5b3b22', speckles: [['#7d5a3a', 700, 1.4], ['#c79f75', 400, 1.1]] },
      walls: 'canyon',
      wallLow: [0.62, 0.32, 0.19], wallHigh: [0.80, 0.46, 0.27], wallTop: [0.86, 0.62, 0.40],
      scenery: 'mesas', sceneryColor: 0xb8714a,
      rock: 0x8a5a3c,
      dust: [0.84, 0.69, 0.50],
    },
  },

  {
    id: 'foundry',
    music: 'foundry',      // playlist in public/music/playlist.json
    name: 'Foundry Canyon',
    blurb: 'Narrow mining gorge: tight bends, two jumps, an old mine tunnel, and slag pools that cook your engines.',
    halfWidth: 13,
    dryLapSeconds: 55,
    controlPoints: [
      [0, -330], [170, -340], [300, -280], [340, -160], [260, -70], [170, -50],
      [140, 30], [220, 100], [330, 160], [370, 300], [260, 400],
      [100, 370], [-20, 300], [-120, 380], [-280, 390], [-370, 290], [-300, 170],
      [-380, 60], [-410, -80], [-330, -210], [-180, -310],
    ],
    obstacles: [
      [0.10, 5, 2.6], [0.32, -4, 2.4], [0.605, 4, 2.6], [0.70, -5, 2.4], [0.785, 4, 2.5],
    ],
    shortcuts: [
      // Straight through the ridge instead of round the loop: shorter, but narrow and dark.
      { name: 'Mine Tunnel', from: 0.15, to: 0.33, halfWidth: 9, covered: true, via: [[375, -95], [330, -30], [370, 30], [335, 95]] },
    ],
    ramps: [
      // Each on one of the few straight runs, so a pod in the air lands before the next bend. None on the
      // start straight, where it would sit among the grid.
      { route: 0, at: 0.457, rubble: [[5, [-5.5, -1, 3.5]], [6, [-7.5, -3, 1.5]]] },
      { route: 0, at: 0.862, rubble: [[5, [-3.5, 1, 5.5]], [6, [-1.5, 3, 7.5]]] },
    ],
    hotZones: [[0.36, 0.47], [0.72, 0.80]],
    heatMult: 1.4,
    crust: [],
    // Overhead rail bridges across the gorge (lap fractions). Scenery only: pods pass underneath.
    bridges: [0.08, 0.52, 0.64],
    look: {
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
    },
  },

  {
    id: 'flats',
    music: 'flats',      // playlist in public/music/playlist.json
    name: 'Salt Flats',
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
    music: 'stadium',      // playlist in public/music/playlist.json
    name: 'Crossroads Stadium',
    blurb: 'Purpose-built figure of eight. The straights cross in the middle, and nobody has right of way.',
    halfWidth: 18,
    dryLapSeconds: 44,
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
    music: 'stadium',      // playlist in public/music/playlist.json
    name: 'Leapfrog Stadium',
    blurb: 'The circuit crosses itself three times. Big ramps throw you over the traffic; come up short and you land in it.',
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
    // The Sprint: a long run down the lake bed, a lane each, with a few gentle kinks where the course
    // follows the firm salt. Flat out the whole way, if the engines and the fuel will stand it.
    id: 'salt-mile',
    kind: 'sprint',
    music: 'flats',      // playlist in public/music/playlist.json
    name: 'Salt Flat Sprint',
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
    look: {
      sky: 0xcfe2ee, fogNear: 500, fogFar: 2000,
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
];

export const DEFAULT_TRACK = 'desert';
/** Is this a sprint (point to point, one run) rather than a circuit? */
export const isSprint = (def) => def?.kind === 'sprint';
export const trackDef = (id) => TRACKS.find((t) => t.id === id) ?? TRACKS.find((t) => t.id === DEFAULT_TRACK);
export const isTrackId = (id) => TRACKS.some((t) => t.id === id);
