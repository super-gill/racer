/**
 * Keeps the career (credits, parts and their condition, junk yard, crew, record; shared/career.js) in
 * the browser or the desktop app's save file (storage.js), shared by the game and the workshop.
 */
import { garageSpec } from '../shared/garage.js';
import { newCareer, sanitizeCareer, isCareerSave, canRace, LOANER_SPEC } from '../shared/career.js';
import { storage } from './storage.js';

export const CAREER_KEY = 'pod-proto.career.v2';
/** The save from before careers (v0.19 to v0.23): read once to start the career, then left alone. */
const OLD_GARAGE_KEY = 'pod-proto.garage.v1';
/** The save as it was before hulls (v0.87), kept once in case anything went wrong on the way over (oldSaves.js). */
const BEFORE_HULLS_KEY = `${CAREER_KEY}.before-hulls`;
/** Pod choice values (POD_CHOICE_KEY) for your own pod and the scrap dealer's loaner. */
export const GARAGE_CHOICE = '__garage';
export const LOANER_CHOICE = '__loaner';
export const GARAGE_POD_NAME = 'Garage frame';
export const LOANER_NAME = 'Loaner';

/** The saved career; the old garage save, upgraded; or a new one. Saved straight away, so its shop stays put. */
export function loadCareer() {
  let text = null, raw = null;
  try {
    text = storage.getItem(CAREER_KEY) ?? storage.getItem(OLD_GARAGE_KEY);
    raw = JSON.parse(text);
  } catch { /* storage blocked or bad JSON */ }
  const c = sanitizeCareer(raw);
  if (raw?.v === c.v && raw.season && raw.prizes) return c;
  // Never throw away a save this version can't read: keep a copy beside it before starting again.
  if (text && !isCareerSave(raw)) {
    try { storage.setItem(`${CAREER_KEY}.unreadable`, text); } catch { return c; }
  }
  if (raw?.v === 2) {
    try { storage.setItem(BEFORE_HULLS_KEY, text); } catch { return c; }
  }
  saveCareer(c);
  return c;
}

/** Saves the career. Returns false if it couldn't be stored. */
export function saveCareer(c) {
  try { storage.setItem(CAREER_KEY, JSON.stringify(c)); return true; } catch { return false; }
}

/**
 * Throws the career away and starts a new one. The old garage save goes too, so its credits can't come back.
 * Settings (sound, controls, camera) have keys of their own and stay. Returns false if it couldn't be stored.
 */
export function resetCareer() {
  if (!saveCareer(newCareer())) return false;
  try { storage.removeItem(OLD_GARAGE_KEY); } catch { /* the new career is saved, and is read first */ }
  return true;
}

/** The loaner, as a saved pod record. */
export const loanerPod = () => ({ name: LOANER_NAME, spec: LOANER_SPEC, loaner: true });

/** Your own pod as a saved pod record, { name, spec, garage: true }, or the loaner while it has parts missing. */
export function loadGaragePod() {
  const c = loadCareer();
  return canRace(c) ? { name: GARAGE_POD_NAME, spec: garageSpec(c), garage: true } : loanerPod();
}
