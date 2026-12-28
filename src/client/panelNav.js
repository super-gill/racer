/**
 * Getting round a panel of buttons without a mouse: which one is next in the direction pressed, and changing a slider, a
 * list, a number or a colour from Left and Right. Used by the hangar, and by the screens made of rows of buttons (the main
 * menu, the setup page before a race and the pause screen), for the arrow keys and a controller.
 */
import { focused } from './dom.js';

/** Colours to step through where a mouse would open the browser's colour picker, which a controller can't work. */
const COLOURS = ['#b8261c', '#d8572a', '#e08a1e', '#d9a21b', '#f2d24a', '#7a9a3a', '#4a5230', '#2f7d5b', '#3aa6a0', '#3d7fc1', '#27408b', '#5b3a8c', '#a0457e', '#f2e6d0', '#b8ab8c', '#8a8f94', '#4d5a5e', '#1a1410'];

/**
 * The button to go to from `at`: across -1 or 1 for left and right, down -1 or 1 for up and down. The nearest one that
 * way, straight ahead before off to the side. Up and down go on to the next in reading order if nothing is that way, and
 * round from the end to the start. Buttons that stay put over a scrolling panel (.stay) come after all the others,
 * however near they look.
 * @param {any[]} stops @returns {any}
 */
export function nextStop(stops, at, across, down) {
  const from = stops.indexOf(at);
  if (from < 0) return down < 0 ? stops.at(-1) : stops[0];
  const stays = (el) => !!el.closest('.stay');
  const step = stops[(from + down + stops.length) % stops.length];
  if (down < 0 && stays(at) && !stays(step)) return step;
  const a = at.getBoundingClientRect();
  let best = null, least = Infinity;
  for (const el of stops) {
    if (el === at || stays(el) !== stays(at)) continue;
    const b = el.getBoundingClientRect();
    const ahead = across ? (across > 0 ? b.left - a.right : a.left - b.right) : (down > 0 ? b.top - a.bottom : a.top - b.bottom);
    if (ahead < -3) continue;
    // How far off to the side: nothing while they overlap.
    const aside = across ? Math.max(0, b.top - a.bottom, a.top - b.bottom) : Math.max(0, b.left - a.right, a.left - b.right);
    // Left and right stay on the same line of buttons or cards.
    if (across && aside > 0) continue;
    const middle = across ? Math.abs(b.top + b.bottom - a.top - a.bottom) : Math.abs(b.left - a.left);
    const far = ahead + aside * 2 + middle * 0.1;
    if (far < least) { least = far; best = el; }
  }
  return best ?? (across ? null : step);
}

/** Left or Right on a slider, a list, a number or a colour: changes it, as the mouse would. Returns false for anything else. */
export function adjust(el, step) {
  if (el?.matches?.('select')) el.selectedIndex = (el.selectedIndex + step + el.options.length) % el.options.length;
  else if (el?.matches?.('input[type=color]')) {
    const k = COLOURS.indexOf(el.value);
    el.value = COLOURS[k < 0 ? (step > 0 ? 0 : COLOURS.length - 1) : (k + step + COLOURS.length) % COLOURS.length];
  } else if (el?.matches?.('input[type=range], input[type=number]')) { if (step > 0) el.stepUp(); else el.stepDown(); }
  else return false;
  for (const type of ['input', 'change']) el.dispatchEvent(new Event(type, { bubbles: true }));
  return true;
}

/**
 * The arrow keys on a screen made of rows: Up / Down move between buttons, Left / Right pick along a row of setting
 * buttons. Returns whether it used them.
 */
export function rowKeys(page, pressed) {
  if (pressed.has('ArrowUp') || pressed.has('ArrowDown')) {
    // A row of setting buttons is one stop: its picked button. Everything else on show is a stop of its own.
    const stops = [...page.querySelectorAll('button:not([data-tab]), select')].filter((b) => !b.disabled && b.offsetParent
      && (!b.closest('.setting-row') || b.classList.contains('on') || b === document.activeElement));
    const k = stops.indexOf(document.activeElement);
    const step = pressed.has('ArrowUp') ? -1 : 1;
    const next = k < 0 ? (step > 0 ? 0 : stops.length - 1) : (k + step + stops.length) % stops.length;
    stops[next]?.focus();
    return true;
  }
  const row = document.activeElement?.closest?.('.setting-row');
  if (row && page.contains(row) && (pressed.has('ArrowLeft') || pressed.has('ArrowRight'))) {
    const buttons = [...row.querySelectorAll('button')].filter((b) => !b.disabled);
    const k = buttons.indexOf(focused());
    const next = buttons[(k + (pressed.has('ArrowLeft') ? -1 : 1) + buttons.length) % buttons.length];
    next.click();
    next.focus();
    return true;
  }
  return false;
}
