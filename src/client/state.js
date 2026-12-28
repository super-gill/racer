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

/** What each is like, for the settings. */
export const CONTROL_MODE_NOTES = {
  point: 'The easier mouse. Move it to where you want the nose to go: the frame turns there and straightens up by itself. Left hand runs the engines.',
  mouse: 'The mouse is a steering wheel that stays where you leave it, so you bring it back yourself. Left hand runs the engines.',
  steady: 'The easier keyboard. W S move both levers, A D turn: a tap for a little, hold for more. Let go and the nose stays where it is pointing.',
  linked: 'Keyboard only: W S move both levers, A D pull the inside lever back. You catch the spin yourself.',
  manual: 'Keyboard only: W S left lever, Up Down right lever. Full control, hardest to drive.',
  pad: 'One hand per engine on a PS5 or other controller.',
};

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
  screen: 'title',           // 'title' | 'hangar' | 'ready' (the setup page before a race) | 'day' (the scenes round a race of the season, dayScenes.js) | 'race' | 'podium' (celebration.js) | 'standings' | 'lobby' (LAN only)
  paused: false,
  resultsTimer: 0,           // counts down to showing results after the local pod finishes or is out
  recoverRequested: false,
  myPod: null,               // the pod this player picked: { name, spec, garage or loaner if it is a career pod }
  localPod: null,            // the pod in the race that this player drives (null when watching a LAN race)
  followed: null,            // the pod the camera and race display follow
  views: new Map(),          // pod id to its model on screen (podView.js)
  tournament: null,          // solo cup or season event in progress (shared/tournament.js), or null
  season: false,             // that is a career season event: its progress is in the career save (shared/season.js run)
  day: null,                 // a race of the season: what goes on around it (shared/raceDay.js), or null for any other race
  qualifying: false,         // on the track alone for the times that set its grid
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
