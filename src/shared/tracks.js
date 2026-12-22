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
 *   faults                 cracks across the whole open ground that no pod can drive over: { route, at, span,
 *                          ramps }. at: fraction along the route where the near edge is; span: how wide the
 *                          crack is (units). ramps: [lateral, half width] the race organisers have laid across it,
 *                          with gaps between: a pod has to go for one. Missing them drops the pod in (a wreck
 *                          without damage: the crew lifts it out past the far edge)
 *   hotZones               stretches of the main track [from, to] (lap fractions) where the air is so hot the
 *                          engines heat up faster (heatMult). Only changes heat, never handling
 *   crust                  stretches [from, to] of cracked salt crust: pods kick up spray there (visual only)
 *   look                   colours and set dressing for the client (see scene.js). wideScenery: spread the mesas over
 *                          the whole track's ground (a big circuit). lake: water inside the lap { color, inset }
 *
 *   fuelLoad               fuel for the race, as a fraction of a full tank. Below 1 (a sprint): everyone starts part
 *                          full. Above 1 (a long race): everyone gets extra tanks strapped on, in proportion to
 *                          their own, so a pod with a bigger tank still carries more. Fuel is weight either way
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
 *   look.rough             colours of the rough ground
 *
 * A track may cross itself (the stadium tracks). track.js finds the crossroads, and the road stays open
 * across them: no walls, and pods can drive straight over. Ramps just before one let pods jump it.
 */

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

/** Track kinds: what a race there tests. Results are counted by kind in the career record. */
export const KINDS = { 'all-rounder': 'All-rounder', technical: 'Technical', speed: 'Speed', sprint: 'Sprint', 'long-haul': 'Long haul',
  endurance: 'Endurance', hazard: 'Hazard', heat: 'Heat' };
/** Track styles: how it is laid out and looks, whatever it tests. */
export const STYLES = { canyon: 'Canyon', berms: 'Wide berms', stadium: 'Stadium', 'open-course': 'Open course', 'point-to-point': 'Point to point' };

export const TRACKS = [
  {
    id: 'desert',
    kinds: ['all-rounder'],
    style: 'canyon',
    music: 'desert',      // playlist in public/music/playlist.json
    name: 'Desert Canyon',
    blurb: 'Sandstone canyon with rock pillars, two jumps and the Gully shortcut.',
    halfWidth: 24,
    dryLapSeconds: 45,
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
    name: 'Foundry Canyon',
    blurb: 'Mining gorge: tight bends, two jumps, an old mine tunnel, and slag pools that cook your engines.',
    halfWidth: 18,
    dryLapSeconds: 50,
    controlPoints: [
      [0, -330], [170, -340], [300, -280], [340, -160], [255, -70], [172, -38],
      [160, 35], [225, 100], [330, 160], [370, 300], [260, 400],
      [100, 370], [-20, 318], [-120, 380], [-280, 390], [-375, 285], [-318, 170],
      [-380, 60], [-410, -80], [-330, -210], [-180, -310],
    ],
    obstacles: [
      [0.10, 7, 2.6], [0.32, -5.5, 2.4], [0.605, 5.5, 2.6], [0.70, -7, 2.4], [0.785, 5.5, 2.5],
    ],
    shortcuts: [
      // Straight through the ridge instead of round the loop: shorter, but narrow and dark.
      { name: 'Mine Tunnel', from: 0.14, to: 0.345, halfWidth: 10, covered: true, via: [[352, -120], [347, -30], [337, 70]] },
    ],
    ramps: [
      // Each on one of the few straight runs, so a pod in the air lands before the next bend. None on the
      // start straight, where it would sit among the grid.
      { route: 0, at: 0.457, rubble: [[5, [-10, -5.5, -1, 3.5, 8]], [6, [-12, -7.5, -3, 1.5, 6]]] },
      { route: 0, at: 0.862, rubble: [[5, [-8, -3.5, 1, 5.5, 10]], [6, [-6, -1.5, 3, 7.5, 12]]] },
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
    // The open course: a marked route across a wide basin, walled far out, with rough ground between.
    // Fast sweepers in the open, a tight canyon set piece, a hairpin through an old wreck field, two jumps,
    // a ravine shortcut that pays if you get it right, checkpoint gates, and a pit lane for fuel and repairs.
    id: 'basin',
    kinds: ['endurance', 'hazard'],
    style: 'open-course',
    music: 'desert',      // playlist in public/music/playlist.json
    name: 'Wreckers Basin',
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
    // The Sprint: a long run down the lake bed, a lane each, with a few gentle kinks where the course
    // follows the firm salt. Flat out the whole way, if the engines and the fuel will stand it.
    id: 'salt-mile',
    kinds: ['sprint'],
    style: 'point-to-point',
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
    grid: [[-6, -17.5], [-6, -10.5], [-6, -3.5], [-6, 3.5], [-6, 10.5], [-6, 17.5]],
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

export const DEFAULT_TRACK = 'desert';
/** Is this a sprint (point to point, one run) rather than a circuit? */
export const isSprint = (def) => !!def?.kinds?.includes('sprint');
/** A track's tags in words, e.g. 'Technical + Heat · Canyon'. */
export const trackTags = (def) => `${def.kinds.map((k) => KINDS[k]).join(' + ')} · ${STYLES[def.style]}`;
export const trackDef = (id) => TRACKS.find((t) => t.id === id) ?? TRACKS.find((t) => t.id === DEFAULT_TRACK);
export const isTrackId = (id) => TRACKS.some((t) => t.id === id);
