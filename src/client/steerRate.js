/**
 * Steering amount for mouse steering: how hard the pod turns for a given turn of the wheel (client/mouse.js).
 *
 * 100% is the standard steering: the end of the wheel asks for the assist's full turn rate.
 *   Below 100%  the whole wheel asks for less, so 30% on the end of the wheel is 30% of the full turn rate.
 *               Mouse travel stays the same, which is what makes small corrections easy at speed.
 *   Above 100%  the wheel gets to its end with less mouse travel. The end is still the full turn rate:
 *               what the pod can really do is up to its engines and build, and no setting goes past that.
 *
 * There are two amounts, saved in this browser: one for circuits and one for sprints. A sprint with real
 * bends (Canyon Dash, tagged technical) uses the circuits one: it needs about 70% of the full turn rate.
 * The scroll wheel changes the one in use during a race; both are on the Settings page. They only change
 * what this player's wheel asks for, so in a LAN race everyone keeps their own.
 */
import { isSprint } from '../shared/tracks.js';
import { clamp } from '../shared/utils.js';
import { storage } from './storage.js';

export const STEER_RATES = [0.15, 0.2, 0.3, 0.4, 0.5, 0.6, 0.8, 1, 1.5, 2];
// Sprints: AI drivers held to 30% run the other three sprints as fast as with full steering.
const DEFAULTS = { circuit: 1, sprint: 0.3 };
const STORAGE_KEYS = { circuit: 'pod-proto.steer-circuit', sprint: 'pod-proto.steer-sprint' };

const rates = { ...DEFAULTS };
for (const kind of Object.keys(rates)) {
  try {
    const saved = Number(storage.getItem(STORAGE_KEYS[kind]));
    if (STEER_RATES.includes(saved)) rates[kind] = saved;
  } catch { /* storage blocked: use the default */ }
}

/** Which amount a track uses: 'circuit' or 'sprint'. */
export const steerKind = (def) => (isSprint(def) && !def.kinds.includes('technical') ? 'sprint' : 'circuit');
export const steerRate = (kind) => rates[kind];
export const steerRateName = (rate) => `${Math.round(rate * 100)}%`;

export function setSteerRate(kind, rate) {
  if (!STEER_RATES.includes(rate)) return;
  rates[kind] = rate;
  try { storage.setItem(STORAGE_KEYS[kind], String(rate)); } catch { /* not saved, still applied */ }
}

/** Moves an amount up (1) or down (-1) one step, stopping at the ends. */
export function stepSteerRate(kind, step) {
  setSteerRate(kind, STEER_RATES[clamp(STEER_RATES.indexOf(rates[kind]) + step, 0, STEER_RATES.length - 1)]);
}

/** Below 100%: the share of the full turn rate the end of the wheel asks for. */
export const steerLimit = (rate) => Math.min(1, rate);
/** Above 100%: how much further the wheel turns for the same mouse travel. */
export const steerTravel = (rate) => Math.max(1, rate);
