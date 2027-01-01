/**
 * Graphics quality: how sharp the picture is and how much casts a shadow. Looks only, so a race is the same on all of them.
 *
 * Automatic starts on High and goes down a step when races don't run smoothly (watchSpeed), for players who would never
 * look for a setting. It remembers where it got to, and never goes back up by itself: picking Automatic again does that.
 *
 * Nothing here draws. Whatever a level changes is done by whoever owns it, from onQuality.
 */
import { storage } from './storage.js';

/**
 * ratio: the most screen pixels drawn per page pixel. sharp: a share of that, under 1 for a softer picture that is quicker to draw.
 * shadow: the size of the sun's shadow picture. scenery: does the scenery cast shadows too, or only the machines?
 */
export const LEVELS = {
  high: { name: 'High', ratio: 2, sharp: 1, shadow: 2048, scenery: true },
  medium: { name: 'Medium', ratio: 1, sharp: 1, shadow: 1024, scenery: true },
  low: { name: 'Low', ratio: 1, sharp: 0.7, shadow: 1024, scenery: false },
};
const ORDER = Object.keys(LEVELS);
export const QUALITY_CHOICES = ['auto', ...ORDER];

const CHOICE_KEY = 'pod-proto.quality', AUTO_KEY = 'pod-proto.quality-auto';
const load = (key, allowed, fallback) => { try { const v = storage.getItem(key); return allowed.includes(v) ? v : fallback; } catch { return fallback; } };
const save = (key, value) => { try { storage.setItem(key, value); } catch { /* not saved, still applied */ } };

let choice = load(CHOICE_KEY, QUALITY_CHOICES, 'auto');
let auto = load(AUTO_KEY, ORDER, 'high');        // where Automatic has got to
const listeners = [];

export const qualityChoice = () => choice;
export const qualityLevel = () => (choice === 'auto' ? auto : choice);
export const quality = () => LEVELS[qualityLevel()];
/** Screen pixels drawn per page pixel. */
export const pixelRatio = () => Math.min(devicePixelRatio, quality().ratio) * quality().sharp;
/** Runs fn whenever the level in use changes. */
export const onQuality = (fn) => { listeners.push(fn); };

function change(set) {
  const was = qualityLevel();
  set();
  slow = seconds = frames = 0;
  if (qualityLevel() !== was) for (const fn of listeners) fn();
}

export function setQuality(to) {
  change(() => {
    choice = QUALITY_CHOICES.includes(to) ? to : 'auto';
    save(CHOICE_KEY, choice);
    if (choice === 'auto') { auto = 'high'; save(AUTO_KEY, auto); }
  });
}

const TOO_SLOW = 28;        // frames a second. Under 30, as some laptops are held to 30 on battery, and looking worse wouldn't help those
const WINDOW = 1.5, SLOW_WINDOWS = 3;       // seconds each measure takes, and how many slow ones in a row it takes: a hitch isn't a slow computer
let seconds = 0, frames = 0, slow = 0, rate = 0;

/** Frames a second lately, in races. 0 before there has been one. */
export const frameRate = () => Math.round(rate);

/**
 * Every frame of a race being flown, with the real time it took. Returns the level's name when Automatic has just gone down to it.
 * A frame of half a second or more was the page being away, or a track being built, so it doesn't count.
 */
export function watchSpeed(dt) {
  if (dt >= 0.5) return null;
  seconds += dt;
  frames++;
  if (seconds < WINDOW) return null;
  rate = frames / seconds;
  slow = rate < TOO_SLOW ? slow + 1 : 0;
  seconds = frames = 0;
  const next = ORDER[ORDER.indexOf(auto) + 1];
  if (slow < SLOW_WINDOWS || choice !== 'auto' || !next) return null;
  change(() => { auto = next; save(AUTO_KEY, auto); });
  return LEVELS[next].name;
}
