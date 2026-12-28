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

/** The buttons that stay put while the rest of their screen scrolls. */
const isFixed = (el) => !!el.closest('.stay, .settings-head');

/** Can you see it in the part of the page that scrolls? Going by its middle, so one cut in half at the edge counts. */
export function inView(scroller, el) {
  const v = scroller.getBoundingClientRect(), b = el.getBoundingClientRect(), middle = (b.top + b.bottom) / 2;
  return isFixed(el) || (middle > Math.max(v.top, 0) && middle < Math.min(v.bottom, innerHeight));
}

/**
 * Moves the highlight from `at` to `next`, unless that would leave you lost. If the page was scrolled away from the
 * highlight, it comes to what you are looking at. If the next button is a long way off, or back at the other end, and
 * there is more page that way, the page scrolls instead: so a page of nothing but text can be read with the d-pad.
 * down: -1 or 1 for up and down, 0 for left and right.
 * @param {any} scroller @param {any[]} stops @param {any} at @param {any} next
 */
export function moveTo(scroller, stops, at, next, down) {
  const seen = stops.filter((el) => !isFixed(el) && inView(scroller, el));
  const known = stops.includes(at), lost = !known || !inView(scroller, at);
  if (lost && seen.length) { (down < 0 ? seen.at(-1) : seen[0]).focus({ preventScroll: true }); return; }
  const left = down > 0 ? scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop : down < 0 ? scroller.scrollTop : 0;
  if (left > 2 && next && !(known && isFixed(at))) {
    const v = scroller.getBoundingClientRect(), a = at.getBoundingClientRect(), b = next.getBoundingClientRect();
    const away = down > 0 ? b.top - v.bottom : v.top - b.bottom, back = next === at || (known && (down > 0 ? b.top < a.top : b.top > a.top));
    if (back || away > scroller.clientHeight / 3 || (down > 0 && isFixed(next))) { scroller.scrollTop += down * scroller.clientHeight * 0.4; return; }
  }
  next?.focus();
}

/** The one of these nearest to where a button was, for when pressing it took it off the page. @param {any[]} stops */
export function nearestTo(stops, was) {
  const far = (el) => { const b = el.getBoundingClientRect(); return Math.abs(b.top - was.top) * 2 + Math.abs(b.left - was.left); };
  return stops.reduce((best, el) => (!best || far(el) < far(best) ? el : best), null);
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
    const stops = [...page.querySelectorAll('button:not([data-tab], [data-step]), select')].filter((b) => !b.disabled && b.offsetParent
      && (!b.closest('.setting-row') || b.classList.contains('on') || b === document.activeElement));
    const k = stops.indexOf(document.activeElement);
    const step = pressed.has('ArrowUp') ? -1 : 1;
    const next = k < 0 ? (step > 0 ? 0 : stops.length - 1) : (k + step + stops.length) % stops.length;
    moveTo(page.closest('.menu-card') ?? page.querySelector('.card') ?? page, stops, document.activeElement, stops[next], step);
    return true;
  }
  const row = document.activeElement?.closest?.('.setting-row');
  if (row && page.contains(row) && (pressed.has('ArrowLeft') || pressed.has('ArrowRight'))) {
    /** @type {any[]} */
    const all = [...row.querySelectorAll('button:not([data-step])')], buttons = all.filter((b) => !b.disabled);
    const k = buttons.indexOf(focused());
    const next = buttons[(k + (pressed.has('ArrowLeft') ? -1 : 1) + buttons.length) % buttons.length];
    next.click();
    next.focus();
    return true;
  }
  return false;
}
