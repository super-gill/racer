/**
 * Keeps the garage (credits, owned parts, junk shop; shared/garage.js) in this browser, shared by the
 * game and the workshop. Credits are earned by racing the garage pod, in any race type, solo or LAN.
 */
import { sanitizeGarage, garageSpec } from '../shared/garage.js';

export const GARAGE_KEY = 'pod-proto.garage.v1';
/** Pod choice value (POD_CHOICE_KEY) for the garage pod. */
export const GARAGE_CHOICE = '__garage';
export const GARAGE_POD_NAME = 'Garage pod';

/** The saved garage, or a new one (saved straight away, so its shop stays put). */
export function loadGarage() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(GARAGE_KEY) || 'null'); } catch { /* storage blocked or bad JSON */ }
  const g = sanitizeGarage(raw);
  if (!raw) saveGarage(g);
  return g;
}

/** Saves the garage. Returns false if the browser won't store it. */
export function saveGarage(g) {
  try { localStorage.setItem(GARAGE_KEY, JSON.stringify(g)); return true; } catch { return false; }
}

/** The garage pod, as a saved pod record: { name, spec, garage: true }. */
export const loadGaragePod = () => ({ name: GARAGE_POD_NAME, spec: garageSpec(loadGarage()), garage: true });
