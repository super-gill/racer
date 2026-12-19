/**
 * Fixed game constants. Anything you will want to tweak while driving lives in tuning.js
 * instead, and is exposed in the tuning panel.
 * Shared by the browser client and the Node host, so no browser-only code here.
 */

export const GAME_TITLE = 'WORKING TITLE';     // placeholder name, change in one place
export const VERSION = '0.4.0';
export const LAPS = 3;
export const FIXED_DT = 1 / 120;               // physics runs at a fixed 120 steps per second
export const SPEED_DISPLAY = 7;                // sim units per second to km/h shown on the HUD

export const TRACK_HALF_WIDTH = 18;            // distance from track centre to wall
export const SAMPLE_SPACING = 4;               // distance between centreline samples
export const WALL_PLATEAU = 26;                // width of the canyon rim beyond each wall
export const IDLE_SPOOL = 0.3;                 // engine revs at idle, as a fraction of maximum
export const FUEL_CAPACITY = 100;              // fuel units in a full tank
export const DRY_LAP_SECONDS = 54;             // rough lap time without afterburner, for the fuel-to-finish estimate
export const DRY_CRUISE_POWER = 0.7;           // average revs over a lap without afterburner, for the same estimate

// Track centreline control points (x, z). A closed Catmull-Rom curve runs through them.
export const CONTROL_POINTS = [
  [0, -300], [250, -320], [420, -220], [430, -40], [300, 40], [260, 160],
  [380, 280], [300, 400], [80, 380], [-60, 250], [-200, 320], [-380, 260],
  [-420, 60], [-300, -80], [-380, -220], [-220, -320],
];

// Rock pillars on the racing surface: [fraction of lap, lateral offset, radius].
// Positive lateral offset is to the right of the racing direction.
export const OBSTACLE_LAYOUT = [
  [0.12, -7, 3.5], [0.20, 8, 3.0], [0.33, 0, 4.0],
  [0.52, 6, 3.5], [0.63, -4, 3.0], [0.75, 9, 4.0], [0.86, -8, 3.2],
];

// Shortcuts: narrow canyons that leave the main track and rejoin it further round the lap.
// from / to: lap fractions on the main track where the shortcut leaves and rejoins.
// via: control points (x, z) the shortcut runs through in between. rocks: [fraction along the
// shortcut, lateral offset, radius], like OBSTACLE_LAYOUT.
export const SHORTCUTS = [
  { name: 'Gully', from: 0.18, to: 0.372, halfWidth: 10, via: [[462, -40], [490, 20], [468, 90], [492, 160], [452, 236]] },
];

// Jump ramps. route: 0 for the main track, 1 for the first shortcut, and so on. at: fraction along
// that route. rubble: low rocks just past the ramp that a pod in the air clears, as rows of
// [samples past the lip, [lateral offsets]]. Each leaves a narrow way round for anyone too slow to jump.
const RUBBLE_LEFT_OPEN = [[5, [-5.5, 0, 5.5, 11]], [6, [-7, -2.5, 3, 8.5]]];
export const RAMPS = [
  { route: 0, at: 0.445, rubble: RUBBLE_LEFT_OPEN.map(([ahead, lats]) => [ahead, lats.map((l) => -l)]) },
  { route: 0, at: 0.905, rubble: RUBBLE_LEFT_OPEN },
  { route: 1, at: 0.63, rubble: [[5, [-7.5, -3, 1.5]], [6, [-5.5, -1]]] },
];

// AI opponents. pod: which Pod Workshop preset they race. lane: preferred lateral offset.
// topSpeed: in sim units per second. The field is filled from the top of this list.
// shortcut: chance (0 to 1) of taking each shortcut on a given lap.
export const AI_DRIVERS = [
  { name: 'Varrick Sol',   pod: 'Bluebird',       lane: -5, topSpeed: 93, steerGain: 2.4, boostHeatLimit: 0.55, shortcut: 0.5 },
  { name: 'Mira Kade',     pod: 'Copperhead',     lane:  4, topSpeed: 97, steerGain: 2.2, boostHeatLimit: 0.70, shortcut: 0.6 },
  { name: 'Dusk Oro',      pod: 'Night Shift',    lane:  0, topSpeed: 90, steerGain: 2.6, boostHeatLimit: 0.45, shortcut: 0.2 },
  { name: 'Hale Brannock', pod: 'Desert Surplus', lane: -8, topSpeed: 91, steerGain: 2.5, boostHeatLimit: 0.60, shortcut: 0.4 },
  { name: 'Juno Vex',      pod: 'Rustbucket',     lane:  7, topSpeed: 95, steerGain: 2.3, boostHeatLimit: 0.50, shortcut: 0.6 },
];

// AI settings used to drive a human's pod after they finish, or in autodrive.
export const HUMAN_AI = { lane: 0, topSpeed: 90, steerGain: 2.4, boostHeatLimit: 0.5, phase: 0, shortcut: 0.5 };

// Starting grid behind the line: [samples behind the line, lateral offset]. Three rows of two.
// Its length is the field size: 2 to 4 humans plus AI to fill.
export const GRID = [[-10, -7], [-10, 7], [-22, -7], [-22, 7], [-34, -7], [-34, 7]];

// Collision circles in pod-local space [forward offset, radius]: engine pair and cockpit.
export const COLLISION_CIRCLES = [[2.6, 2.6], [-4.4, 1.5]];
