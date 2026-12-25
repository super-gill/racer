/**
 * Fixed game constants. Anything you will want to tweak while driving lives in tuning.js
 * instead, and is exposed in the tuning panel.
 * Shared by the browser client and the Node host, so no browser-only code here.
 */

// The game's name: a placeholder. Change it here and nowhere else. The menu, the window, the app, its installer and the .exe
// all take it from here. The save folder (desktop/main.js) and the app id (desktop/builder.mjs) stay as they are, whatever it is.
export const GAME_TITLE = 'Working Title';
export const GAME_FILE = GAME_TITLE.replace(/[^A-Za-z0-9]+/g, '');  // the same, for file names
export const VERSION = '0.101.0';
// LAN races are mothballed for v1: no Multiplayer button, and the host only answers this computer. true brings them back.
// They still work with the host started with --lan and ?lan in the address, which is how the tests keep them working.
export const MULTIPLAYER = false;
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

// AI opponents. pod: which Pod Workshop preset they race. The field is filled from the top of this list.
// How well they all drive is the race's difficulty (Easy / Normal / Hard, see DIFFICULTIES in ai.js);
// these are each driver's own quirks on top:
// lane: lateral offset they drift towards when not on the racing line (Easy drivers mostly).
// pace: how hard they push through bends, about 1 (1.02 = 2% faster cornering than the difficulty's).
// shortcut: Easy only, chance (0 to 1) of taking each shortcut on a given lap. Normal and Hard
// drivers take a shortcut when it is quicker.
// rough: how readily they shove a rival they are level with, 0 (never) to 1. Not on Easy.
export const AI_DRIVERS = [
  { name: 'Varrick Sol',   pod: 'Bluebird',       lane: -5, pace: 0.98, shortcut: 0.5, rough: 0 },
  { name: 'Mira Kade',     pod: 'Copperhead',     lane:  4, pace: 1.02, shortcut: 0.6, rough: 0.5 },
  { name: 'Dusk Oro',      pod: 'Night Shift',    lane:  0, pace: 0.95, shortcut: 0.2, rough: 0 },
  { name: 'Hale Brannock', pod: 'Desert Surplus', lane: -8, pace: 0.96, shortcut: 0.4, rough: 0.3 },
  { name: 'Juno Vex',      pod: 'Rustbucket',     lane:  7, pace: 1.00, shortcut: 0.6, rough: 1 },
];

// AI settings used to drive a human's pod after they finish, while their window is away, or in autodrive.
// Normal difficulty, whatever the race's: it should hold the place, not win it for them.
export const HUMAN_AI = { lane: 0, pace: 1, phase: 0, shortcut: 0.5, difficulty: 'normal' };

// Starting grid behind the line: [samples behind the line, lateral offset]. Three rows of two.
// Its length is the field size: 2 to 4 humans plus AI to fill.
export const GRID = [[-10, -7], [-10, 7], [-22, -7], [-22, 7], [-34, -7], [-34, 7]];

// Collision circles for walls and rocks, in pod-local space [forward offset, radius]: engine pair and cockpit. A little
// smaller than the pod looks, and the same for every pod. What pods have for each other is in podShape.js.
export const COLLISION_CIRCLES = [[2.6, 2.6], [-4.4, 1.5]];
