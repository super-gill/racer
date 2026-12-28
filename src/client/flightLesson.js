/**
 * The flying lesson: one thing at a time on an empty track, then a short race against slow rivals. This module is what the
 * pilot is asked to do, how it knows they have done it, and the card that says so; soloRace.js sets up the two races.
 *
 *   client.lesson 'flight'  alone at the flying school. On the grid until the levers are at full, then round and round
 *                           until every step is done. A crash only puts the pod back (Pod.training), and fuel never runs out
 *   client.lesson 'race'    two laps there against five slow rivals (ai.js level 'school'), with a tip now and then
 *
 * Each step's words come from the control scheme in use, read every frame, so changing scheme part way changes them too.
 */
import { race, COUNTDOWN } from '../shared/race.js';
import { track, lapSamples, indexDelta, raceLaps } from '../shared/track.js';
import { SPEED_DISPLAY } from '../shared/config.js';
import { fuelCapacity, redLineOf } from '../shared/podBuild.js';
import { heatTargetOf } from '../shared/flaps.js';
import { clamp } from '../shared/utils.js';
import { showCentre } from './hud.js';
import { mouse } from './mouse.js';
import { padLayout, ventsByHand } from './gamepad.js';
import { $ } from './dom.js';
import { client, usesMouse } from './state.js';
import { markLesson } from './lessons.js';

const key = (name) => `<kbd>${name}</kbd>`;

/** What to press for each job, by control scheme. */
const HOW = {
  point: {
    full: `Hold ${key('W')} to push both engine levers to full. They stay where you leave them, so you can let go.`,
    turn: `Move the mouse towards where you want to go, like looking round in a shooter. The frame turns that way and straightens up by itself. In a long bend, keep moving it.`,
    slow: `Hold ${key('right mouse')} for the air brakes. For more, ${key('S')} pulls the levers back, and past the middle the engines push backwards.`,
    burn: `Levers at full (${key('W')}), then hold ${key('left mouse')}.`,
    again: `${key('W')} takes the levers back to full.`,
  },
  steady: {
    full: `Hold ${key('W')} to push both engine levers to full. They stay where you leave them, so you can let go.`,
    turn: `Tap ${key('A')} or ${key('D')} to turn a little, hold for more. Let go just before the nose gets where you want it, and it stays there.`,
    slow: `Hold ${key('Down')} for the air brakes. For more, ${key('S')} pulls the levers back, and past the middle the engines push backwards.`,
    burn: `Levers at full (${key('W')}), then hold ${key('Shift')}.`,
    again: `${key('W')} takes the levers back to full.`,
  },
  mouse: {
    full: `Hold ${key('W')} to push both engine levers to full. They stay where you leave them, so you can let go.`,
    turn: `Move the mouse left or right, like turning a steering wheel. It stays where you leave it: bring it back to fly straight, or press ${key('scroll wheel')} to centre it.`,
    slow: `Hold ${key('right mouse')} for the air brakes. For more, ${key('S')} pulls the levers back, and past the middle the engines push backwards.`,
    burn: `Levers at full (${key('W')}), then hold ${key('left mouse')}.`,
    again: `${key('W')} takes the levers back to full.`,
  },
  linked: {
    full: `Hold ${key('W')} to push both engine levers to full. They stay where you leave them, so you can let go.`,
    turn: `Hold ${key('A')} or ${key('D')} to turn, in short presses. The engines take a moment to answer, so let go before the frame points where you want it.`,
    slow: `Hold ${key('Down')} for the air brakes. For more, ${key('S')} pulls the levers back, and past the middle the engines push backwards.`,
    burn: `Levers at full (${key('W')}), then hold ${key('Shift')}.`,
    again: `${key('W')} takes the levers back to full.`,
  },
  manual: {
    full: `${key('W')} pushes the left engine's lever, ${key('Up')} the right one. Hold both to full. They stay where you leave them.`,
    turn: `Pull one lever back to turn that way: ${key('S')} for left, ${key('Down')} for right. Push it up again to straighten.`,
    slow: `Hold ${key('S')} and ${key('Down')} to pull both levers back. Past the middle the engines push backwards.`,
    burn: `Both levers at full (${key('W')} and ${key('Up')}), then hold ${key('Shift')}.`,
    again: `${key('W')} and ${key('Up')} take the levers back to full.`,
  },
  sticks: {
    full: 'Each stick is one engine. Push both all the way forward and hold them there: let go and that engine drops to idle.',
    turn: 'Ease one stick back to turn that way: left stick back turns left. Level them to fly straight.',
    slow: `Pull ${key('L2')} and ${key('R2')} for the air brakes. For more, pull both sticks back and the engines push backwards.`,
    burn: `Both sticks right forward, then hold ${key('R1')}.`,
    again: 'Both sticks forward again.',
  },
  triggers: {
    full: `${key('L2')} is the left engine, ${key('R2')} the right. Squeeze both all the way and hold them.`,
    turn: `Ease off one trigger to turn that way: less ${key('L2')} turns left. Level them to fly straight.`,
    slow: `Hold ${key('Square')} for the air brakes. For more, ${key('L1')} and ${key('R1')} make the engines push backwards.`,
    burn: `Both triggers all the way in, then hold ${key('Cross')}.`,
    again: 'Both triggers all the way in again.',
  },
};
HOW.hands = { ...HOW.sticks, burn: `Both sticks right forward, then press both sticks in (${key('L3')} ${key('R3')}). They stay lit until you press again or ease back.` };
HOW.raw = HOW.sticks;
HOW.set = {
  full: `Hold ${key('Cross')} until both engines are at full. They stay there when you let go; ${key('Circle')} brings them back.`,
  turn: `Pull ${key('L2')} to turn left, ${key('R2')} to turn right, further to turn harder. Let go to fly straight.`,
  slow: `Pull ${key('L2')} and ${key('R2')} together. ${key('Circle')} takes the engines down as well.`,
  burn: `Engines at full (${key('Cross')}), then hold ${key('R1')}.`,
  again: `${key('Cross')} takes the engines back to full.`,
};

const onPad = () => client.controlMode === 'pad';
const how = () => HOW[onPad() ? padLayout() : client.controlMode] ?? HOW.linked;
const recoverKey = () => key(onPad() ? 'Create' : 'Backspace');

const speedOf = (me) => me.speed * SPEED_DISPLAY;
const hottest = (me) => Math.max(me.components.engineL.heat, me.components.engineR.heat);
const burning = (me) => Math.min(me.components.engineL.afterburner, me.components.engineR.afterburner) > 0.5;
const isOut = (me) => me.components.engineL.flameout > 0 || me.components.engineR.flameout > 0;

const FAST = 300, SLOW = 200;            // km/h, for the braking step
const TO_THE_RIGHT_HANDER = 0.55;        // of a lap: how far the steering step goes, past the only bend to the right

/**
 * The steps, in order.
 *   title, says()   what the card says; goal(s): the one thing to do
 *   done(me, dt, s) how far along it is, 0 to 1. s: this step's own notes, empty when it starts
 *   read            seconds it stays up at least, however quickly it is done
 *   grid            the pod is still held on the grid
 *   look            what to light up on the race display
 *   skip()          not needed with these controls
 */
const STEPS = [
  {
    title: 'Take the controls', grid: true, read: 0, look: ['hud-balance'],
    skip: () => !usesMouse(client.controlMode),
    says: () => `The game needs your mouse to steer with. ${key('Esc')} gives it back at any time, and pauses.`,
    goal: (s) => (s.time > 15 ? `Click anywhere. If nothing happens, press ${key('M')} to fly on the keyboard.` : 'Click anywhere on the game.'),
    done: () => (mouse.locked ? 1 : 0),
  },
  {
    title: 'Two engines, two levers', grid: true, read: 3, look: ['hud-levers'],
    says: () => `Your frame is a seat towed by two jet engines, each with a lever. ${how().full}`,
    goal: () => 'Both levers to full, and you are off.',
    done: (me) => clamp(me.levers.base, 0, 1),
  },
  {
    title: 'Steering', read: 6, look: ['hud-balance'],
    says: () => `One engine pushing harder than the other turns the frame. ${how().turn}`,
    goal: () => 'Follow the road, as far as the bend to the right.',
    done: (me, dt, s) => {
      s.gone = (s.gone ?? 0) + Math.max(0, indexDelta(s.at ?? me.trackIndex, me.trackIndex));
      s.at = me.trackIndex;
      return s.gone / (lapSamples * TO_THE_RIGHT_HANDER);
    },
  },
  {
    title: 'Slowing down', read: 4, look: ['brake-tag'],
    says: () => `Tight bends need less speed. ${how().slow}`,
    goal: (s) => (s.fast ? `Now slow down to ${SLOW} km/h.` : `Get up to ${FAST} km/h first.`),
    done: (me, dt, s) => {
      s.fast ||= speedOf(me) >= FAST;
      return !s.fast ? speedOf(me) / FAST / 2 : clamp(1 - (speedOf(me) - SLOW) / (2 * FAST), 0.5, 1);
    },
  },
  {
    title: 'The afterburner', read: 4, look: ['boost-tag'],
    says: () => `Save this for the straights: a big push for a lot of fuel. It only lights with the engines at full power. ${how().burn}`,
    goal: () => 'Light the afterburner for two seconds.',
    done: (me, dt, s) => { if (burning(me)) s.lit = (s.lit ?? 0) + dt; return (s.lit ?? 0) / 2; },
  },
  {
    title: 'Engine heat', read: 6, look: ['hud-heat'],
    says: (s) => (s.hot
      ? 'The vents on the engines open by themselves and cool them. A frame is quickest with its engines hot, but not past the red line.'
      : `The afterburner heats the engines fast. Past the red line they wear out, and at the very top they cut out.${ventsByHand() && onPad() ? ` You work the vents: hold ${key('L1')} and ${key('R1')} to cool them.` : ''}`),
    goal: (s) => (s.hot ? 'Afterburner off. Let them cool to the green marker.' : 'Hold the afterburner until the heat reaches the red line, then let go.'),
    done: (me, dt, s) => {
      const red = redLineOf(me) - 0.03, rest = heatTargetOf(me) + 0.05, heat = hottest(me);
      if (isOut(me)) { s.hot = true; return 0.5; }
      s.hot ||= heat >= red;
      if (!s.hot) return heat / red / 2;
      return burning(me) ? 0.5 : clamp(1 - (heat - rest) / (2 * (red - rest)), 0.5, 1);
    },
  },
  {
    title: 'Fuel', read: 9, look: ['fuel-bar'],
    says: () => 'The fuel you start with has to last the whole race. The white tick on the fuel bars is what you need to get to the finish without the afterburner. Anything over it is yours to burn.',
    goal: () => `Keep flying. ${how().again}`,
    done: () => 1,
  },
  {
    title: 'Crashing', read: 9, look: ['hud-damage'],
    says: () => 'Hit something hard in a race and your race is over. Scrapes and red-hot engines wear the frame, and a worn frame breaks more easily. Here you are just put back on the track.',
    goal: () => 'Keep it off the walls for a moment longer.',
    done: () => 1,
  },
];

/** Said during the race that follows: from when (seconds into it, or 'grid') and for how long. */
const TIPS = [
  { from: 'grid', title: 'Your first race', says: () => `Two laps against five others. Get the engines up to full before the start: ${how().full}` },
  { from: 9, title: 'Slipstream', says: () => 'Tuck in behind another frame and the air drags at you less. Use it to catch up, then pull out and pass.' },
  { lap: 1, title: 'Last lap', says: () => `Fuel past the white tick is no use after the finish. Burn it on the straights. ${how().burn}` },
];
const TIP_FOR = 9;

const lesson = { step: 0, notes: /** @type {any} */ ({}), left: 0, wrecks: 0, still: 0, note: '', noteFor: 0, over: false, tip: -1, tipFor: 0, wasAuto: false };

/** The steps for the controls in use, for "3 of 8". */
const steps = () => STEPS.filter((s) => !s.skip?.() || STEPS.indexOf(s) === lesson.step);

/** The lesson starts, with the pod on the grid (soloRace.js startLesson). */
export function beginFlight() {
  Object.assign(lesson, { step: -1, wrecks: 0, still: 0, note: '', noteFor: 0 });
  nextStep();
}

function nextStep() {
  do lesson.step++; while (STEPS[lesson.step]?.skip?.());
  lesson.notes = { time: 0 };
  if (lesson.step >= STEPS.length) flightOver();
}

/** Every step is done: the pod flies itself round while the card asks what next. */
function flightOver() {
  markLesson('flight');
  lesson.over = true;
  lesson.wasAuto = client.localPod.autodrive;
  client.localPod.autodrive = true;
  $('lesson-keys').textContent = onPad() ? 'Cross: race   Circle: to the hangar' : 'Enter: race   Esc: to the hangar';
  $('lesson-screen').classList.add('show');
}

/** The lesson has been flown and the card is asking what next. */
export const lessonAsking = () => lesson.over;

/** Puts the lesson away, whichever way it is left: the race, the hangar or the menu. */
export function putLessonAway() {
  if (lesson.over) client.localPod.autodrive = lesson.wasAuto;
  lesson.over = false;
  lesson.tip = -1;
  $('lesson-screen').classList.remove('show');
  showCard(null);
}

/** Is the pod being held on the grid until the pilot is ready? */
export const heldOnGrid = () => client.lesson === 'flight' && client.screen === 'race' && !lesson.over && STEPS[lesson.step]?.grid === true;

/** Every frame of the lesson's two races. dt: 0 while paused. */
export function updateLesson(dt) {
  if (!client.lesson || client.screen !== 'race' || lesson.over) return;
  if (client.lesson === 'flight') updateFlight(dt); else updateTips(dt);
}

function updateFlight(dt) {
  const me = client.localPod, s = lesson.notes, step = STEPS[lesson.step];
  if (step.skip?.()) { nextStep(); return; }         // the controls were changed
  if (step.grid) race.countdown = Math.max(race.countdown, COUNTDOWN);
  keepGoing(me);
  s.time += dt;
  const far = clamp(step.done(me, dt, s), 0, 1), wait = step.read ? clamp(s.time / step.read, 0, 1) : 1;
  watch(me, dt);
  const list = steps();
  showCard({ count: `${list.indexOf(step) + 1} of ${list.length}`, title: step.title, says: step.says(s), goal: step.goal(s), note: lesson.noteFor > 0 ? lesson.note : '', far: Math.min(far, wait), look: step.look });
  if (far < 1 || wait < 1) return;
  if (!step.grid) showCentre('Good', 0.9);
  nextStep();
}

/** Round and round: it never gets to the last lap, or to the bottom of the tank. */
function keepGoing(me) {
  if (me.progress > lapSamples * 0.9) me.progress -= lapSamples;
  me.fuel = Math.max(me.fuel, fuelCapacity(me) * 0.6);
}

function say(note, seconds) { lesson.note = note; lesson.noteFor = seconds; }

/** What goes wrong on the way: a crash, an engine cut out, a pod stuck against something or facing backwards. */
function watch(me, dt) {
  lesson.noteFor -= dt;
  if (me.crashCount > lesson.wrecks) say('In a race that would have been the end. Here the crew puts you back.', 6);
  lesson.wrecks = me.crashCount;
  if (isOut(me)) say('Too hot: that engine has cut out. It relights by itself in a moment.', 3);
  const p = track.pts[me.trackIndex], along = me.vx * p.tx + me.vy * p.ty;
  const lost = race.phase === 'racing' && me.state === 'racing' && (along < -5 || (me.speed < 12 && me.levers.base > 0.5));
  lesson.still = lost ? lesson.still + dt : 0;
  if (lesson.still > 3) say(`Stuck, or facing the wrong way? ${recoverKey()} puts you back on the road.`, 2);
}

function updateTips(dt) {
  const me = client.localPod;
  if (race.phase === 'countdown' && lesson.tip > 0) lesson.tip = -1;      // raced again
  const next = TIPS[lesson.tip + 1];
  const due = next && me.active && (next.from === 'grid' ? race.phase === 'countdown' : next.lap ? me.highestLine >= raceLaps - 1 : race.time >= Number(next.from));
  if (due) { lesson.tip++; lesson.tipFor = TIP_FOR; }
  lesson.tipFor -= dt;
  const tip = lesson.tipFor > 0 && me.active ? TIPS[lesson.tip] : null;
  showCard(tip ? { count: 'Tip', title: tip.title, says: tip.says(), goal: '', note: '', far: null, look: [] } : null);
}

/* ---------- The card ---------- */

let shown = '';
let lit = '';

/** Draws the card, or takes it away (null). Touches the page only when something on it changed. */
function showCard(card) {
  const look = (card?.look ?? []).join();
  if (look !== lit) {
    for (const el of document.querySelectorAll('.lesson-look')) el.classList.remove('lesson-look');
    for (const id of card?.look ?? []) $(id)?.classList.add('lesson-look');
    lit = look;
  }
  const el = $('lesson-card'), html = card ? `<div class="lesson-count">${card.count}</div><h2>${card.title}</h2><p>${card.says}</p>`
    + `${card.goal ? `<p class="lesson-goal">${card.goal}</p>` : ''}${card.note ? `<p class="lesson-note">${card.note}</p>` : ''}${card.far == null ? '' : '<div class="lesson-bar"><i></i></div>'}` : '';
  if (html !== shown) { el.innerHTML = shown = html; el.classList.toggle('show', !!card); }
  if (card?.far != null) el.querySelector('i').style.width = `${(card.far * 100).toFixed(1)}%`;
}
