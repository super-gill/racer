/**
 * The hangar tour: a card that goes round the room one place at a time, for a career's first visit. It ends on the
 * calendar, with the first race ready to go. hangar.js draws the room and opens the panels; everything in it still works meanwhile.
 */
import { SLOT_KEYS } from '../shared/parts.js';
import { ranking, standingOf } from '../shared/season.js';
import { $, ordinal } from './dom.js';
import { padInHand } from './gamepad.js';
import { hadLesson, markLesson, isNewPilot } from './lessons.js';

/**
 *   title, says(c)  the card, for this career
 *   view            the place to look at (hangarScene.js lookAt), or your pod
 *   open            the panel to open with it
 *   tags            the name tags to light, or el: something else on the page
 */
const STOPS = [
  { title: 'Your hangar', says: (c) => `Career races start and end here. The frame is old and worn, but it is yours, and you have ${c.credits} cr to make it better. ${padInHand() ? 'The left stick walks, the right stick looks round, and Cross uses what is in front of you. Triangle lists every place.' : 'W A S D walk, hold a mouse button and move to look round, and click a thing to use it. Tab lists every place.'}`, el: '#hangar-bar .purse' },
  { title: 'Parts', says: () => 'Your frame is a hull with eight parts in it. Each label shows one and the condition it is in. Go up to one to repair it, or to swap it for a spare. Worn parts make a frame slower, and easier to destroy.', tags: SLOT_KEYS },
  { title: 'Frame rating', says: () => 'These bars compare your frame with one on new stock parts, and the rating sums them up. Each league has a limit on it, so there is such a thing as too good a frame.', el: '#hangar-stats' },
  { title: 'Shops', says: () => 'The computer has every maker\'s showroom, with new machines and parts. The junk yard sells used parts: cheaper, worn, and now and then a bargain. Rivals, makers and sponsors write to you on the computer too, and a line along the top says when there is something new.', view: 'shops', tags: ['shop', 'mail'] },
  { title: 'The season', says: (c) => `The calendar has a whole year of events: ${c.season.calendar.length} of them, some for money and some for league points. Sign up for the ones you want, and race them from there. You can only do one at a time, and no time passes until you race. To practise for nothing, take a test run at your home track.`, view: 'races', tags: ['board', 'home'] },
  { title: 'Race for the ranking', says: (c) => `The standings show how you move up. Championships and trials give league points, and the calendar says which events do. There are ${ranking(c.season).length} pilots, and you are ${ordinal(standingOf(c.season).rank)}. Finish a season in the top three of your league and you go up to the next one.`, view: 'season', tags: ['season'] },
  { title: 'Your first event', says: () => 'An open race: no points, and every place pays something. Damage stays on your frame after a race, so come back here to mend it. That is all there is to it. Good luck.', open: 'board', last: true },
];

let at = -1;
let wanted = false;
/** What hangar.js does for the tour: go(panel, view) opens a panel or looks at a place. */
let room = { go: (panel, view) => {} };

export const onTour = () => at >= 0;
/** Is it looking at a place, with your pod out of view? */
export const tourLooksAway = () => !!STOPS[at]?.view;

/** The next visit to the hangar starts with the tour, whoever is asking. */
export function wantTour() { wanted = true; }

/** Coming into the hangar: the tour, if it was asked for or this is someone new. Returns true if it starts. */
export function beginTour(career, hooks) {
  if (!wanted && (hadLesson('tour') || !isNewPilot(career))) return false;
  wanted = false;
  room = hooks;
  at = 0;
  show(career);
  return true;
}

/** Next stop. Returns false after the last one. */
export function nextStop(career) {
  at++;
  if (at >= STOPS.length) { endTour(); return false; }
  show(career);
  return true;
}

export function endTour() {
  if (!onTour()) return;
  at = -1;
  markLesson('tour');
  light();
  $('hangar-tour').classList.remove('show');
}

function show(career) {
  const stop = STOPS[at];
  room.go(stop.open ?? null, stop.view ?? null);
  $('hangar-tour').innerHTML = `<div class="lesson-count">${at + 1} of ${STOPS.length}</div><h2>${stop.title}</h2><p>${stop.says(career)}</p>
    <button data-do="tournext" class="primary">${stop.last ? 'Got it' : 'Next'}</button>${stop.last ? '' : '<button data-do="tourskip">Skip the tour</button>'}`;
  $('hangar-tour').classList.add('show');
  $('hangar-tour').classList.toggle('high', !stop.view && !stop.open);
  light();
  $('hangar-tour').querySelector('button').focus();
}

/** Lights what the card is about. Every frame, as the hangar draws its tags again whenever something changes. */
export function light() {
  const stop = STOPS[at], lit = new Set((stop?.tags ?? []).map((tag) => document.querySelector(`#hangar-tags [data-tag="${tag}"]`)).concat(stop?.el ? document.querySelector(stop.el) : []));
  for (const el of document.querySelectorAll('#hangar .lesson-look')) if (!lit.has(el)) el.classList.remove('lesson-look');
  for (const el of lit) el?.classList.add('lesson-look');
}
