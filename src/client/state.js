/**
 * What this browser is doing right now: which screen, which race, whose pod. One object, `client`, shared
 * by the race, menu, LAN and control modules.
 */
import { lobbyChoice } from './lobby.js';
import { YOU } from '../shared/season.js';
import { storage } from './storage.js';

// With a mouse the right hand drives and the left hand runs the engines (fuel map, heat target). Point to steer and
// steadied keys are the easier of each pair (steadySteer.js). The first keyboard assist ('assisted' in levers.js) was
// dropped from the choices (December 2026); steadied keys took its place.
export const CONTROL_MODE_NAMES = { point: 'Mouse: point to steer', mouse: 'Mouse: steering wheel', steady: 'Keys: steadied', linked: 'Keys: linked levers', manual: 'Keys: manual levers', pad: 'Controller' };

/** Schemes that capture the mouse. */
export const usesMouse = (mode) => mode === 'point' || mode === 'mouse';

export const CONTROL_MODES = Object.keys(CONTROL_MODE_NAMES);   // M cycles them in this order

const DEFAULT_CONTROL_MODE = 'point';

export const CONTROL_MODE_KEY = 'pod-proto.control-mode';

const savedControlMode = () => {
  try {
    const m = storage.getItem(CONTROL_MODE_KEY);
    if (m === 'assisted') return 'steady';   // the old keyboard default: what replaced it
    return CONTROL_MODES.includes(m) ? m : DEFAULT_CONTROL_MODE;
  } catch { return DEFAULT_CONTROL_MODE; }
};

/** Client-only settings and screen state. */
export const client = {
  mode: 'solo',              // 'solo' | 'lan'
  controlMode: savedControlMode(), // 'point' (default) | 'mouse' | 'steady' | 'linked' | 'manual' | 'pad', saved in this browser
  screen: 'title',           // 'title' | 'hangar' | 'race' | 'standings' | 'lobby' (LAN only)
  paused: false,
  resultsTimer: 0,           // counts down to showing results after the local pod finishes or is out
  recoverRequested: false,
  myPod: null,               // the pod this player picked: { name, spec, garage or loaner if it is a career pod }
  localPod: null,            // the pod in the race that this player drives (null when watching a LAN race)
  followed: null,            // the pod the camera and race display follow
  views: new Map(),          // pod id to its model on screen (podView.js)
  tournament: null,          // solo cup or season event in progress (shared/tournament.js), or null
  season: false,             // that is a career season event: its progress is in the career save (shared/season.js run)
  scored: false,             // this race of it has been scored
  drivers: null,             // who the AI drives as: racers from your league (shared/racers.js), or null for the usual five
  league: null,              // with drivers: that league (shared/season.js LEAGUES), which sets how well they drive and what a win pays
  paid: false,               // this race is settled: prize money and damage are in the career save (or it wasn't a career pod)
  wrecked: null,             // the part that took the crash if the local pod was destroyed ('engineL' | 'engineR' | 'cockpit')
  careerPod: 'garage',       // career races and test runs: in the 'garage' pod or the 'loaner'
  challenge: null,           // the legendary pod this race is for (shared/legends.js id): you against it, and it is yours if you win
  lesson: null,              // the flying lesson (flightLesson.js): 'flight' (alone, learning) or 'race' (the short race after it), or null
  replay: null,              // watching the race just flown (replay.js): { leave() }, or null
  test: false,               // this race is a test run on the home track: alone, no prize, no lasting damage
};

export const SOLO_KEY = YOU;        // the solo player's row in the tournament table

/** The career pod the local player is racing, 'garage' or 'loaner' (the two that earn credits), or null. */
export function careerPod() {
  const pod = client.mode === 'lan' ? lobbyChoice().pod : client.myPod;
  return pod.garage ? 'garage' : pod.loaner ? 'loaner' : null;
}
