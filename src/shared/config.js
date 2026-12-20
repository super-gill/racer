/**
 * Fixed game constants. Anything you will want to tweak while driving lives in tuning.js
 * instead, and is exposed in the tuning panel.
 * Shared by the browser client and the Node host, so no browser-only code here.
 */

export const GAME_TITLE = 'WORKING TITLE';     // placeholder name, change in one place
export const VERSION = '0.10.0';
export const LAPS = 3;
export const FIXED_DT = 1 / 120;               // physics runs at a fixed 120 steps per second
export const SPEED_DISPLAY = 7;                // sim units per second to km/h shown on the HUD

export const LANE_WIDTH_REFERENCE = 18;        // half width the AI lane offsets are set for; they scale with the road
export const SAMPLE_SPACING = 4;               // distance between centreline samples
export const WALL_PLATEAU = 26;                // width of the canyon rim beyond each wall
export const IDLE_SPOOL = 0.3;                 // engine revs at idle, as a fraction of maximum
export const FUEL_CAPACITY = 100;              // fuel units in a full standard tank (small and long-range tanks differ, podBuild.js)
export const DRY_CRUISE_POWER = 0.7;           // average revs over a lap without afterburner, for the fuel-to-finish estimate

// Tracks (centrelines, rocks, shortcuts, ramps) are in tracks.js.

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
