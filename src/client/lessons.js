/**
 * Which lessons this player has had: 'flight' (flightLesson.js) and 'tour' (hangarTour.js). A lesson skipped counts as had.
 */
import { storage } from './storage.js';

const KEY = 'pod-proto.lessons';

function load() {
  try { return JSON.parse(storage.getItem(KEY)) ?? {}; } catch { return {}; }
}

export const hadLesson = (name) => load()[name] === true;

export function markLesson(name) {
  try { storage.setItem(KEY, JSON.stringify({ ...load(), [name]: true })); } catch { /* not saved: it is offered again next time */ }
}

/** Someone who has raced a career, before there were lessons or since, isn't new. */
export const isNewPilot = (career) => career.record.races === 0;
