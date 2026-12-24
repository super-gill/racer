/**
 * Main menu: small pages shown one at a time inside the title screen (index.html, .menu-page).
 *
 *   home     by type of play: Career (your credits on it; goes to the hangar, hangar.js), Practice, Multiplayer; then Settings and How to play, smaller
 *   practice Single race, Sprint or a cup in any other pod (earns nothing), or the Free build workshop
 *   multi    LAN race (mode and track are picked in the lobby, shared with everyone)
 *   setup    track (practice: the circuits, sprint: the sprint courses), pod and AI difficulty, then Start
 *   lesson   the flying lesson: how you want to fly, or just the hangar tour. First on the home page for someone new
 *   settings control scheme, camera, HUD size, music volume (rows of buttons, filled in by menuPages.js), and the way to reset
 *   reset    start the career again: says what goes, and asks
 *   howto    the rules, in tabs
 *
 * Buttons say what they do with data attributes: data-go="page" opens a page (data-mode is passed
 * along), data-back goes back, data-href leaves for another page of the site, data-action="name"
 * calls the action handler. Pure navigation: menuPages.js answers the buttons.
 */
import { TRACKS, isSprint, trackTags } from '../shared/tracks.js';
import { POINTS } from '../shared/tournament.js';
import { CUPS, cupDef } from '../shared/cups.js';
import { DIFFICULTY_BLURBS } from '../shared/ai.js';
import { $, escapeHtml, focused } from './dom.js';

const root = () => $('title-screen');

const menu = {
  page: 'home',
  history: [],      // pages to go back to
  mode: 'practice', // setup page: 'practice' | 'sprint' | 'cup'
  cup: CUPS[0].id,  // setup page: which cup, in 'cup' mode
  track: null,      // the track shown as picked
  lastTrack: {},    // per mode, the track picked last time on its setup page
};
/** @type {Record<string, (...args: any[]) => void>} */
let handlers = { action: () => {}, trackPicked: () => {}, difficultyPicked: () => {}, setting: () => {}, pageShown: () => {} };

/** Which kind of race the setup page is for: 'practice', 'sprint' or 'cup'. */
export const setupMode = () => menu.mode;
export const setupCup = () => cupDef(menu.cup);
export const menuPage = () => menu.page;

/**
 * Wires the buttons. action(name): data-action buttons ('hangar', 'start', 'lan', 'reset-career').
 * trackPicked(id): a practice track was clicked. difficultyPicked(d): an AI difficulty was clicked.
 * setting(name, value): a Settings button (data-setting, data-value) was clicked.
 * pageShown(name): a page is about to show, to fill it in (settings, home's credits).
 */
export function initMenu(h) {
  handlers = { ...handlers, ...h };
  // A button per cup, where the Practice page has a place for them.
  for (const place of root().querySelectorAll('[data-cups]')) {
    place.outerHTML = CUPS.map((c) => `<button data-go="setup" data-mode="cup" data-cup="${c.id}">`
      + `${escapeHtml(c.name)}<span>${c.tracks.length} races against the AI, points for each</span></button>`).join('');
  }
  root().addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (!button || !root().contains(button)) return;
    if (button.dataset.track) {
      handlers.trackPicked(button.dataset.track);
      $('setup-start').focus();
    } else if (button.dataset.difficulty) {
      handlers.difficultyPicked(button.dataset.difficulty);
      $('setup-start').focus();
    } else if (button.dataset.setting) {
      handlers.setting(button.dataset.setting, button.dataset.value);
      button.focus();
    } else if (button.dataset.tab) showTab(button.dataset.tab);
    else if (button.dataset.go) {
      if (button.dataset.mode) { menu.mode = button.dataset.mode; menu.cup = button.dataset.cup ?? menu.cup; }
      openPage(button.dataset.go);
    } else if ('back' in button.dataset) back();
    else if (button.dataset.href) location.href = button.dataset.href;
    else if (button.dataset.action) handlers.action(button.dataset.action);
  });
  showPage('home');
}

export function openPage(name) {
  menu.history.push(menu.page);
  showPage(name);
}

/** Goes back a page. Returns false on the home page, where there's nowhere to go. */
export function back() {
  if (!menu.history.length) return false;
  showPage(menu.history.pop());
  return true;
}

/** Shows one page and puts the keyboard on its first button. */
export function showPage(name) {
  menu.page = name;
  if (name === 'home') menu.history = [];
  if (name === 'setup') renderSetup();
  if (name === 'howto') showTab('basics');
  handlers.pageShown(name);
  for (const page of root().querySelectorAll('.menu-page')) page.classList.toggle('show', page.dataset.page === name);
  focusFirst();
}

function focusFirst() {
  const page = currentPage();
  const first = page?.querySelector('button.primary:not([hidden])') ?? page?.querySelector('.setting-row button.on')
    ?? page?.querySelector('button:not(.back):not([data-tab]):not([hidden]):not(:disabled)') ?? page?.querySelector('button');
  first?.focus();
}

const currentPage = () => root().querySelector(`.menu-page[data-page="${menu.page}"]`);

function showTab(name) {
  const page = currentPage();
  for (const b of page.querySelectorAll('[data-tab]')) b.classList.toggle('on', b.dataset.tab === name);
  for (const t of page.querySelectorAll('.menu-tab')) t.classList.toggle('show', t.dataset.tabPage === name);
}

/** Marks the picked practice track. */
export function setMenuTrack(id) {
  menu.track = id;
  if (menu.page === 'setup' && menu.mode !== 'cup') menu.lastTrack[menu.mode] = id;
  for (const b of root().querySelectorAll('#setup-tracks button')) b.classList.toggle('on', b.dataset.track === id);
  root().querySelector('#setup-tracks button.on')?.scrollIntoView({ block: 'nearest' });   // the list scrolls
}

/** Marks the picked AI difficulty and says what it means. */
export function setMenuDifficulty(d) {
  for (const b of root().querySelectorAll('#setup-difficulty button')) b.classList.toggle('on', b.dataset.difficulty === d);
  $('setup-difficulty-note').textContent = DIFFICULTY_BLURBS[d] ?? '';
}

/** Setup page: every track to pick from for practice, or the cup's fixed running order. */
function renderSetup() {
  const series = cupDef(menu.cup);
  const cup = menu.mode === 'cup', sprint = menu.mode === 'sprint';
  $('setup-title').textContent = cup ? series.name : sprint ? 'Sprint' : 'Practice';
  $('setup-note').textContent = cup
    ? `${series.blurb} ${series.tracks.length} races in this order. Points for 1st to 6th (${POINTS.join(', ')}), none if you are out. No restarts.`
    : sprint
      ? 'One flat-out run, point to point, on a part-full tank. Manage heat, fuel map and afterburner for the best time and trap speed. R restarts.'
      : 'Pick a track. R restarts the race any time.';
  const list = cup ? series.tracks.map((id) => TRACKS.find((t) => t.id === id)) : TRACKS.filter((t) => isSprint(t) === sprint);
  $('setup-tracks').innerHTML = list.map((t, i) => cup
    ? `<div class="track-row"><b>${i + 1}. ${escapeHtml(t.name)}</b><span class="tags">${escapeHtml(trackTags(t))}</span><span>${escapeHtml(t.blurb)}</span></div>`
    : `<button data-track="${t.id}">${escapeHtml(t.name)}<span class="tags">${escapeHtml(trackTags(t))}</span><span>${escapeHtml(t.blurb)}</span></button>`).join('');
  if (cup) return;
  // The loaded track has to be one of this page's: otherwise the one picked here last time, or the first.
  if (list.some((t) => t.id === menu.track)) setMenuTrack(menu.track);
  else handlers.trackPicked(list.find((t) => t.id === menu.lastTrack[menu.mode])?.id ?? list[0].id);
}

/**
 * Keys on the menu. Up / Down move between buttons (and the pod picker), Left / Right pick along a row of
 * setting buttons (Settings, AI difficulty) and switch tabs on How to play,
 * Esc or Backspace go back. Enter is the browser's own: it clicks the focused button.
 * Returns the keys it didn't use.
 */
export function menuKeys(pressed) {
  const page = currentPage();
  if (!page) return pressed;
  if (pressed.has('Escape') || pressed.has('Backspace')) { back(); return new Set(); }
  if (pressed.has('ArrowUp') || pressed.has('ArrowDown')) {
    // A row of setting buttons is one stop: its picked button. Everything else is a stop of its own.
    const stops = [...page.querySelectorAll('button:not([data-tab]), select')].filter((b) => !b.disabled && !b.hidden
      && (!b.closest('.setting-row') || b.classList.contains('on') || b === document.activeElement));
    const k = stops.indexOf(document.activeElement);
    const step = pressed.has('ArrowUp') ? -1 : 1;
    const next = k < 0 ? (step > 0 ? 0 : stops.length - 1) : (k + step + stops.length) % stops.length;
    stops[next]?.focus();
    return new Set();
  }
  const row = document.activeElement?.closest?.('.setting-row');
  if (row && page.contains(row) && (pressed.has('ArrowLeft') || pressed.has('ArrowRight'))) {
    const buttons = [...row.querySelectorAll('button')].filter((b) => !b.disabled);
    const k = buttons.indexOf(focused());
    const next = buttons[(k + (pressed.has('ArrowLeft') ? -1 : 1) + buttons.length) % buttons.length];
    next.click();
    next.focus();
    return new Set();
  }
  if (menu.page === 'howto' && (pressed.has('ArrowLeft') || pressed.has('ArrowRight'))) {
    const tabs = [...page.querySelectorAll('[data-tab]')];
    const k = tabs.findIndex((b) => b.classList.contains('on'));
    const step = pressed.has('ArrowLeft') ? -1 : 1;
    showTab(tabs[(k + step + tabs.length) % tabs.length].dataset.tab);
    return new Set();
  }
  return pressed;
}
