/**
 * Main menu: small pages shown one at a time inside the title screen (index.html, .menu-page).
 *
 *   home    Single player, Multiplayer, Pod workshop, How to play
 *   single  Practice or the Canyon Cup, then setup
 *   multi   LAN race (mode and track are picked in the lobby, shared with everyone)
 *   setup   track (practice only), pod and AI difficulty, then Start
 *   howto   the rules, in tabs
 *
 * Buttons say what they do with data attributes: data-go="page" opens a page (data-mode is passed
 * along), data-back goes back, data-href leaves for another page of the site, data-action="name"
 * calls the action handler. Pure navigation: main.js does the racing.
 */
import { TRACKS } from '../shared/tracks.js';
import { TOURNAMENT_NAME, TOURNAMENT_TRACKS } from '../shared/tournament.js';
import { DIFFICULTY_BLURBS } from '../shared/ai.js';

const $ = (id) => document.getElementById(id);
const root = () => $('title-screen');
const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const menu = {
  page: 'home',
  history: [],      // pages to go back to
  mode: 'practice', // setup page: 'practice' | 'cup'
  track: null,      // the practice track shown as picked
};
let handlers = { action: () => {}, trackPicked: () => {}, difficultyPicked: () => {} };

/** Which kind of race the setup page is for: 'practice' or 'cup'. */
export const setupMode = () => menu.mode;
export const menuPage = () => menu.page;

/**
 * Wires the buttons. action(name): data-action buttons ('start', 'lan').
 * trackPicked(id): a practice track was clicked. difficultyPicked(d): an AI difficulty was clicked.
 */
export function initMenu(h) {
  handlers = { ...handlers, ...h };
  root().addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (!button || !root().contains(button)) return;
    if (button.dataset.track) {
      handlers.trackPicked(button.dataset.track);
      $('setup-start').focus();
    } else if (button.dataset.difficulty) {
      handlers.difficultyPicked(button.dataset.difficulty);
      $('setup-start').focus();
    } else if (button.dataset.tab) showTab(button.dataset.tab);
    else if (button.dataset.go) {
      if (button.dataset.mode) menu.mode = button.dataset.mode;
      openPage(button.dataset.go);
    } else if ('back' in button.dataset) back();
    else if (button.dataset.href) location.href = button.dataset.href;
    else if (button.dataset.action) handlers.action(button.dataset.action);
  });
  showPage('home');
}

function openPage(name) {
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
  for (const page of root().querySelectorAll('.menu-page')) page.classList.toggle('show', page.dataset.page === name);
  focusFirst();
}

function focusFirst() {
  const page = currentPage();
  const first = page?.querySelector('button.primary') ?? page?.querySelector('button:not(.back):not([data-tab])') ?? page?.querySelector('button');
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
  for (const b of root().querySelectorAll('#setup-tracks button')) b.classList.toggle('on', b.dataset.track === id);
}

/** Marks the picked AI difficulty and says what it means. */
export function setMenuDifficulty(d) {
  for (const b of root().querySelectorAll('#setup-difficulty button')) b.classList.toggle('on', b.dataset.difficulty === d);
  $('setup-difficulty-note').textContent = DIFFICULTY_BLURBS[d] ?? '';
}

/** Setup page: every track to pick from for practice, or the cup's fixed running order. */
function renderSetup() {
  const cup = menu.mode === 'cup';
  $('setup-title').textContent = cup ? TOURNAMENT_NAME : 'Practice';
  $('setup-note').textContent = cup
    ? 'Three races, one on each track, in this order. Points for 1st to 6th (10, 8, 6, 5, 4, 3), none if you are out. No restarts.'
    : 'Pick a track. R restarts the race any time.';
  const list = cup ? TOURNAMENT_TRACKS.map((id) => TRACKS.find((t) => t.id === id)) : TRACKS;
  $('setup-tracks').innerHTML = list.map((t, i) => cup
    ? `<div class="track-row"><b>${i + 1}. ${escapeHtml(t.name)}</b><span>${escapeHtml(t.blurb)}</span></div>`
    : `<button data-track="${t.id}">${escapeHtml(t.name)}<span>${escapeHtml(t.blurb)}</span></button>`).join('');
  if (!cup) setMenuTrack(menu.track);
}

/**
 * Keys on the menu. Up / Down move between buttons (and the pod picker), Left / Right switch tabs on How to play,
 * Esc or Backspace go back. Enter is the browser's own: it clicks the focused button.
 * Returns the keys it didn't use.
 */
export function menuKeys(pressed) {
  const page = currentPage();
  if (!page) return pressed;
  if (pressed.has('Escape') || pressed.has('Backspace')) { back(); return new Set(); }
  if (pressed.has('ArrowUp') || pressed.has('ArrowDown')) {
    const buttons = [...page.querySelectorAll('button:not([data-tab]), select')].filter((b) => !b.disabled);
    const k = buttons.indexOf(document.activeElement);
    const step = pressed.has('ArrowUp') ? -1 : 1;
    const next = k < 0 ? (step > 0 ? 0 : buttons.length - 1) : (k + step + buttons.length) % buttons.length;
    buttons[next]?.focus();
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
