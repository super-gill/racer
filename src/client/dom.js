/**
 * Small helpers for the page, shared by the screens.
 */

/** The element with this id. Typed as any: the ids are all in index.html, whatever kind of element they are.
 * @returns {any} */
export const $ = (id) => document.getElementById(id);

/** The element the keyboard is on. @returns {any} */
export const focused = () => document.activeElement;

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/** Text made safe to put in HTML: names come from players and saves. */
export const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (c) => ENTITIES[c]);

/** Fills an element with lines of plain text. */
export const showLines = (el, lines) => { el.innerHTML = lines.map((l) => `<div>${escapeHtml(l)}</div>`).join(''); };

/** 1st, 2nd, 3rd, 4th, 11th, 21st... */
export const ordinal = (n) => `${n}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? 'th'}`;
