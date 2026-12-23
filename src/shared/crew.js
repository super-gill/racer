/**
 * Pit crews: who works on your pod between races and in the pit lane. Droids are cheap and slow, humans cost more
 * and are quicker and better organised. Hire and let go as you like; the wage is paid after each career race
 * (career.js payCosts). Any crew can be hired in any league. These numbers are here to be tuned.
 *
 *   wage    credits after each career race
 *   mends   the share of a race's wear and damage they put right for nothing afterwards. Scrapped parts stay scrapped
 *   pace    how quickly they work in a pit stop (pits.js), as a multiple of the basic droids
 *
 * One crew for each league, bottom first: a league's racers bring the crew of the same place in this list.
 */
export const CREWS = [
  { id: 'droids', name: 'Basic droids', wage: 0, mends: 0, pace: 1, says: 'Three rebuilt pit droids. Free to run, in no hurry.' },
  { id: 'tuned', name: 'Tuned droids', wage: 10, mends: 0.2, pace: 1.15, says: 'Newer droids that patch the worst of it before you ask.' },
  { id: 'mechanics', name: 'Two mechanics and droids', wage: 25, mends: 0.35, pace: 1.35, says: 'Your first humans, telling the droids what to do.' },
  { id: 'full', name: 'Full human crew', wage: 55, mends: 0.5, pace: 1.6, says: 'Six people who have done this before.' },
  { id: 'top', name: 'Top crew', wage: 100, mends: 0.65, pace: 1.9, says: 'The best hands in the pit lane, and they know it.' },
];

/** The crew with this id, or the basic droids. */
export const crewDef = (id) => CREWS.find((crew) => crew.id === id) ?? CREWS[0];
