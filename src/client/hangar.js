/**
 * The hangar: the career's home. You walk about in it (hangarWalk.js), with a controller, the keys or the mouse, and
 * everything a career does starts by using, or clicking, a thing in the room
 * (hangarScene.js draws it): the parts on your pod and the spares on the racks to fit and repair them, the
 * calendar for the season's events and everything about racing one (calendarPage.js), the standings, the workbench for trims and paint, your home track's map, the
 * engine bench (engineBench.js; shut for now, see ENGINE_BENCH), the sponsors board (sponsorPage.js), your pods (podPage.js), and the computer and the door to the junk yard, which open the
 * makers' showrooms and the shops (shopPages.js). Results come back here.
 *
 * One panel at a time opens on the left (the engine bench takes the whole screen); your pod's stats stay on the right, and show before and after
 * whenever you point at a part you could fit, buy or repair. Close it and you are back on your feet. For anyone who would
 * rather not walk, Triangle or Tab lists every place and part, and the places have keys of their own.
 *
 * Between a championship's races you are not at home: the room is a tent at the track, the road garage, with your pod, what
 * you packed, the workbench and the two boards (ROAD_PLACES), and nothing else.
 *
 * The career itself is in shared/career.js and garage.js. soloRace.js runs the races: this calls
 * handlers.seasonRace(pod), handlers.testRun(trackId, pod), handlers.challenge(legend), handlers.seasonOver(season) and handlers.leave().
 */
import { SLOTS } from '../shared/parts.js';
import { garageSpec, specWith, fittedItem, fixCost, itemTitle } from '../shared/garage.js';
import { findOffer } from '../shared/shops.js';
import { canRace, missingSlots, skipLeagueEvent, joinSpecial, fitPart, budget, repairPart, replacePart, fixPod, sparesHere, packPart, packPod, sparePod, switchToSpare, choosePrize, setHome, hireCrew, LOANER_SPEC } from '../shared/career.js';
import { crewDef } from '../shared/crew.js';
import { viewOf } from '../shared/podBays.js';
import { BRANDS } from '../shared/brands.js';
import { YOU, LEAGUES, TITLES, leagueTable, standingOf, eventInfo, eventEntry, leagueEntry, isOpen, onRoad, wearTitle } from '../shared/season.js';
import { entryFaults } from '../shared/entry.js';
import { podStats, podRating, ratingAsNew, topSpeedKmh, STAT_GROUPS, STAT_RANGE } from '../shared/podBuild.js';
import { trackDef } from '../shared/tracks.js';
import { SPEC_SCHEMA, clone } from '../shared/podPresets.js';
import { formatTime } from '../shared/utils.js';
import { loadCareer, saveCareer } from './careerStore.js';
import { slotName, credits, condClass, changeFrom } from './partCards.js';
import { shopPage, shopActions, openSite, isSite, resetShops, basketSpec } from './shopPages.js';
import { INBOX, inboxActions, mailCard, mailStrip, newCount, openInbox } from './inboxPage.js';
import { news, told, waiting } from '../shared/inbox.js';
import { sponsorPage, sponsorActions, openSponsors, dealSpec, worksPodSpec } from './sponsorPage.js';
import { podPage, podActions, openPods, podSpec } from './podPage.js';
import { isList, lightRow, listKeys, listPlace, listStops, litPreview, litView, lightNext, closesTo, overRoom, pressRow, scrollerOf, settle, showValue, toggleNumbers } from './listPage.js';
import { goToPage, partsPage, crewPage, homePage, workbenchPage, benchValue, isColour, fixLabel, podSummary, repaired, slotNote } from './garagePages.js';
import { seasonPage, seasonTabs } from './seasonPages.js';
import { calendarPage, calendarActions, calendarKeys, isCalendar, litEvent, openCalendar, settleCalendar, resultText } from './calendarPage.js';
import { racerName, shortName, whenText, todayText } from './eventWords.js';
import { dateOf, monthOf, nextEvent, isLate, MONTHS } from '../shared/calendar.js';
import { restore } from '../shared/roadWork.js';
import { benchPage, benchActions, benchDraft, benchHead, benchPieces, benchSound, openBench, nameEngine } from './engineBench.js';
import * as benchView from './benchView.js';
import { ENGINE_BENCH } from '../shared/engineBuild.js';
import { audio } from './audio.js';
import { takePictures } from './partPictures.js';
import { beginTour, nextStop, endTour, onTour, tourLooksAway, light } from './hangarTour.js';
import { toast } from './hud.js';
import * as room from './hangarScene.js';
import { stepWalk } from './hangarWalk.js';
import { nextStop as nextButton, adjust, inView, moveTo, nearestTo } from './panelNav.js';
import { padSticks, padInHand } from './gamepad.js';
import { isDown } from './input.js';
import { renderer } from './scene.js';
import { $, escapeHtml, ordinal, focused } from './dom.js';
import { storage } from './storage.js';

const percent = (v) => `${Math.round(v * 100)}%`;

const PLACES = { season: ['Standings', '7'], board: ['Calendar', 'R'], home: ['Home track', 'H'], shop: ['Junk yard', '1'], bench: ['Workbench', '2'], mail: ['Computer', '3'], crew: ['Crew', '4'], sponsors: ['Sponsors', '5'], pods: ['Frames', '6'], build: ['Engine bench', '8'], leave: ['Main menu', 'Esc'] };
/** The list of places says what each is for. */
const PLACE_NOTES = { season: 'Your league, the ranking and the titles', board: 'Every event of the season: sign up, get ready and race', home: 'Test runs against the clock', shop: 'Used parts, and selling yours', bench: 'Trims and paint', mail: 'Your messages, and every maker\'s showroom', crew: 'Who mends your frame', sponsors: 'Fly for a maker, or wear a sticker', pods: 'Your other frames, and legendary ones to win', build: 'Build an engine of your own' };
/** What there is at the road garage. */
const ROAD_PLACES = ['season', 'board', 'bench', 'leave'];
/** Is a place there now? At home all but the engine bench while it is shut. */
const isThere = (place) => (onRoad(career.season) ? ROAD_PLACES.includes(place) : place !== 'build' || ENGINE_BENCH.open);
const PLACE_KEYS = { KeyR: 'board', KeyH: 'home', Digit1: 'shop', Digit2: 'bench', Digit3: 'mail', Digit4: 'crew', Digit5: 'sponsors', Digit6: 'pods', Digit7: 'season', Digit8: 'build', Numpad1: 'shop', Numpad2: 'bench', Numpad3: 'mail', Numpad4: 'crew', Numpad5: 'sponsors', Numpad6: 'pods', Numpad7: 'season', Numpad8: 'build' };

const state = {
  open: false,
  panel: null,            // 'slot' | 'season' (the standings) | 'board' (the season again, from its calendar) | 'shop' (the junk yard) | 'mail' | 'bench' | 'home' | 'crew' | 'build' (the engine bench) | 'sponsors' | 'pods' | 'list' (every place and part) | null (on foot)
  slot: null,             // the slot the page of your frame is on, or null for all of it
  page: 'league',         // the season panel: 'calendar' and behind it 'event' (who you race next), 'pack' (what to take to a championship) and 'prize' (choosing one you are owed) | 'special' (events your road machines open) | 'league', 'ranking' and 'titles' (the standings)
  detour: null,           // the event whose line on the calendar sent you to the open panel, to mend or change something: closing it goes back there
  /** @type {number | null} */
  card: null,             // when the card about new messages came up, while it is up
  aiming: true,           // on foot: is it what you face that counts, or what the mouse is on?
  shownCredits: null,     // what the sign says: counts up to what you have
};
let career = null;
/** What main.js does when you leave for a race or the menu. @type {Record<string, (...args: any[]) => void>} */
let handlers = { seasonRace: () => {}, testRun: () => {}, challenge: () => {}, leave: () => {} };

/* ---------- Your pod or the loaner, remembered in this browser ---------- */

const PICK_KEY = 'pod-proto.race-board';
const pick = loadPick();
function loadPick() {
  let raw = null;
  try { raw = JSON.parse(storage.getItem(PICK_KEY)); } catch { /* storage blocked or bad JSON */ }
  return { pod: raw?.pod === 'loaner' ? 'loaner' : 'garage' };
}
const savePick = () => { try { storage.setItem(PICK_KEY, JSON.stringify(pick)); } catch { /* not saved, still applied */ } };

/** A new career: back in your own pod, and the shops' basket is empty. */
export function resetHangar() {
  try { storage.removeItem(PICK_KEY); } catch { /* storage blocked */ }
  Object.assign(pick, loadPick());
  resetShops();
}

/* ---------- Coming and going ---------- */

export function initHangar(h) {
  handlers = h;
  $('hangar').addEventListener('click', onClick);
  $('hangar').addEventListener('change', onChange);
  $('hangar').addEventListener('input', onInput);
  // Pointing at a part you could have shows what it would do to the pod, with the mouse or the keyboard.
  for (const type of ['pointerover', 'focusin']) $('hangar').addEventListener(type, (e) => {
    // On a list it goes by what is lit, not by what the mouse is over.
    if (isList($('hangar-panel'))) { if (type === 'focusin' && lightRow($('hangar-panel'), e.target)) { lookAtLit(); preview(null); } return; }
    const card = e.target.closest?.('[data-preview]');
    if (card) preview(card.dataset.preview);
    else if (type === 'focusin' || e.target.closest?.('#hangar-panel')) preview(null);
  });
  $('hangar-panel').addEventListener('pointerleave', () => preview(focused()?.closest?.('[data-preview]')?.dataset.preview ?? null));
  // Holding Enter must not run on from one panel's button into the next (or into a race).
  $('hangar').addEventListener('keydown', (e) => {
    if (e.repeat && ['Enter', 'Space'].includes(e.code)) e.preventDefault();
    // Typing in a field: the game doesn't see the key, so Esc lets go of the field here.
    if (e.code === 'Escape' && e.target.matches('input')) { e.target.blur(); closePanel(); }
  });
  const view = renderer.domElement;
  view.addEventListener('pointerdown', (e) => {
    if (!onFoot() || e.button > 2) return;
    drag = { x: e.clientX, y: e.clientY, far: 0 };
    view.setPointerCapture(e.pointerId);
  });
  // Hold any button and move to look round. A press that hardly moves is a click.
  view.addEventListener('pointermove', (e) => {
    if (!state.open) return;
    if (drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      Object.assign(drag, { x: e.clientX, y: e.clientY, far: drag.far + Math.abs(dx) + Math.abs(dy) });
      if (drag.far > 6) { dragged.x += dx * DRAG_TURN; dragged.y += dy * DRAG_TURN; }
    } else mouseAt = { x: e.clientX, y: e.clientY };
  });
  for (const type of ['pointerup', 'pointercancel']) view.addEventListener(type, () => { wasDrag = !!drag && drag.far > 6; drag = null; });
  view.addEventListener('contextmenu', (e) => { if (state.open) e.preventDefault(); });
  view.addEventListener('pointerleave', () => { mouseAt = null; });
  view.addEventListener('click', (e) => {
    if (!state.open || wasDrag) return;
    const found = room.spotAt(e.clientX, e.clientY);
    if (found) openSpot(found.spot);
    else closePanel();
  });
}

/** Into the hangar, from the main menu or back from a race. */
export function enterHangar(panel = null) {
  state.open = true;
  career = loadCareer();
  state.shownCredits ??= career.credits;
  openBench(career);
  $('hangar').classList.add('show');
  refresh(true);
  room.stand();
  openPanel(panel);
  // Someone new gets shown round (hangarTour.js), and hears of their letters the next time they come in.
  if (!beginTour(career, { go: (open, view) => { openPanel(open); if (view) room.lookAt(view); } })) tellOfMail();
  feet();
  room.snap();
}

/** Walking about, with no panel or tour in the way? */
export const onFoot = () => state.open && !state.panel && !onTour() && state.card === null;

/** Everything that goes with being on foot or not: the camera, the prompt and what the page shows. */
function feet() {
  const on = onFoot(), page = $('hangar');
  room.walk(on);
  if (page.classList.contains('on-foot') === on) return;
  page.classList.toggle('on-foot', on);
  aimed = null; aimWait = 0; drag = null; dragged.x = dragged.y = 0;
  room.hover(null);
  showAim();
  // Enter is for what is in front of you, not for the last button pressed.
  if (on) focused()?.blur?.();
}

export function leaveHangar() {
  endTour();
  state.open = false;
  state.shownCredits = career?.credits ?? null;
  mouseAt = null;
  renderer.domElement.style.cursor = '';
  $('hangar').classList.remove('show');
}

/** The bench's plan, on the stand in the room. */
function showOnStand() { if (isThere('build')) room.showEngine(benchDraft(career)); }

/** Everything that follows from the career: the pod, the racks, the signs. rebuild: the pod itself changed. */
function refresh(rebuild = false) {
  room.setRoad(onRoad(career.season) ? ROAD_PLACES : null);
  if (rebuild) room.showPod(garageSpec(career));
  if (rebuild) room.showSpares(sparesHere(career));
  if (rebuild) room.showSparePod(onRoad(career.season) && sparePod(career) ? garageSpec(viewOf(career, sparePod(career).id)) : null);
  showOnStand();
  showCalendarSign();
  showHomeMap();
  showSeasonSign();
  renderTags();
  renderBar();
  renderPanel();
  preview(null);
}

/** Saves a change to the career, says what happened and redraws. Keeps the keyboard where it was. */
function changed(result, rebuild) {
  if (result.ok) saveCareer(career);
  toast(result.text);
  refresh(rebuild && result.ok);
}

/* ---------- Panels ---------- */

function openSpot(spot) {
  if (spot.kind === 'slot') openPanel('slot', spot.slot, spot.item ?? null);
  else openPanel(spot.kind);
}

function openPanel(panel, slot = null, item = null) {
  if (panel === 'leave') { handlers.leave(); return; }
  if (panel && !['slot', 'list'].includes(panel) && !isThere(panel)) return;
  if (panel && !['slot', 'list'].includes(panel)) room.stand(panel, 6);      // closing it leaves you in front of it
  if (panel === 'shop') openSite('yard');
  if (panel === 'build') openBench(career, item);
  if (panel === 'sponsors') openSponsors();
  if (panel === 'pods') openPods(slot ?? undefined);
  showOnStand();
  if (panel === 'mail' && slot === INBOX) readMail();
  else if (panel === 'mail' && slot === 'makers') openSite('makers');       // you came to buy: the messages can wait
  else if (panel === 'mail') { if (!slot && waiting(career).length) readMail(); else openSite(slot ? 'index' : 'makers', slot ?? ''); }
  if (panel === 'slot') lightNext(`parts:${slot ?? ''}`, item ?? 'on');
  if (!state.panel || !panel) takeDetour(null);
  Object.assign(state, { panel, slot, page: panel === 'board' ? 'calendar' : 'league' });
  if (panel === 'board') openCalendar(career);
  $('hangar-panel').classList.toggle('show', !!panel);
  $('hangar-panel').scrollTop = 0;
  $('hangar').dataset.panel = panel ?? '';
  if (!['list', 'bench'].includes(panel)) room.lookAt(panel && panel !== 'slot' ? panel : 'pod');
  renderPanel();
  preview(null);
  if (!panel) { focused()?.blur?.(); return; }
  if (fills($('hangar-panel'))) return;                                     // its lit line has the highlight already
  focusFirst();
  if (panel === 'build') $('hangar-panel').scrollTop = 0;
}

/** Closes the open panel and puts you back on your feet. Returns false if none was open. */
function closePanel() {
  if (!state.panel) return false;
  const event = state.detour;
  if (event && career.season.calendar.includes(event)) { takeDetour(null); openPanel('board'); showEvent(event, true); return true; }
  openPanel(null);
  feet();
  return true;
}

/** Off to another panel from an event's line, or no longer (null). */
function takeDetour(event) { state.detour = event; closesTo(event ? 'Back to the event' : 'Close'); }

/** The calendar, on this event. inside: with the highlight on its lines. */
function showEvent(event, inside = false) { state.page = 'calendar'; openCalendar(career, event, inside); renderPanel(); }

function focusFirst() {
  const panel = $('hangar-panel');
  if (isList(panel)) { settle(panel, listPlace(panel)); return; }
  if (isCalendar(panel)) { settleCalendar(panel); return; }
  (panel.querySelector('.picked button:not(:disabled)') ?? panel.querySelector('button.primary:not(:disabled)')
    ?? panel.querySelector('button:not(:disabled):not([data-do="close"])') ?? panel.querySelector('button'))?.focus();
}

/** The open panel's buttons to move between. A row of choices is one stop: the lit one. @returns {any[]} */
const panelStops = (at = null) => [...$('hangar-panel').querySelectorAll('button:not(:disabled), input, select')].filter((b) => !b.closest('.setting-row') || b.classList.contains('on') || b === at);

/**
 * After a button in the panel has done its work: if that took the button away, the highlight goes to whatever is nearest
 * to where it was. Without one Cross does nothing, which feels stuck.
 */
function keepPlace(was) {
  const panel = $('hangar-panel');
  if (!state.open || !state.panel || onTour()) return;
  if (isList(panel)) { settle(panel, listPlace(panel)); return; }
  if (isCalendar(panel)) { settleCalendar(panel); return; }
  if (panel.contains(focused())) return;
  const stops = panelStops().filter((b) => !['close', 'restore'].includes(b.dataset.do));      // never the one that undoes it, for money
  (nearestTo(stops, was) ?? /** @type {any} */ (panel.querySelector('button')))?.focus();
}

/** On a page over the room, the camera goes to what is lit. */
function lookAtLit() { const view = litView(); if (view) room.lookAt(view === 'leave' ? 'pod' : view); }

/** Does the open page fill the screen, and see to its own highlight? */
const fills = (panel) => isList(panel) || isCalendar(panel);

function renderPanel() {
  const panel = $('hangar-panel');
  showMail();
  if (!state.panel) { panel.innerHTML = ''; return; }
  const at = focused(), key = panel.contains(at) ? `[data-do="${at.dataset.do}"]${at.dataset.id ? `[data-id="${at.dataset.id}"]` : ''}` : null;
  if (['season', 'board'].includes(state.panel) && state.page === 'calendar') { panel.innerHTML = calendarPage(career, seasonTabs(state.page), pick.pod); settleCalendar(panel); return; }
  const list = LISTS[state.panel], was = listPlace(panel);
  if (list) { panel.innerHTML = list(career); settle(panel, was); lookAtLit(); return; }
  const [title, body, head] = enginePanel();
  panel.innerHTML = `<div class="hangar-head"><h1>${escapeHtml(title)}</h1>${head}<button data-do="close">Close</button></div><div class="pad-only sub">Circle closes. The right stick scrolls.</div>${body}`;
  if (key && at.dataset.do) panel.querySelector(`${key}:not(:disabled)`)?.focus();
}

/** The panels that are lists, and fill the screen (listPage.js). */
const LISTS = { shop: shopPage, mail: shopPage, pods: podPage, sponsors: sponsorPage, crew: crewPage, bench: workbenchPage, slot: (c) => partsPage(c, state.slot), home: (c) => homePage(c, pick.pod),
  season: (c) => seasonPage(c, { page: state.page }), board: (c) => LISTS.season(c), list: (c) => goToPage(c, placesNow()) };
/** What the right stick scrolls, and where the highlight has to be in view. */
export const hangarScroller = () => $('hangar-panel').querySelector('.cal-about') ?? scrollerOf($('hangar-panel'));

/** The messages are opened, so they are no longer new. */
function readMail() {
  openSite(INBOX);
  openInbox(career);
  saveCareer(career);
}

/** The strip along the top while there is something new, wherever you are in the hangar, and the computer's own screen in the room. */
function showMail() {
  const reading = ['mail', 'shop'].includes(state.panel) && isSite(INBOX), html = reading || onTour() || !isThere('mail') || state.panel === 'build' ? '' : mailStrip(career);
  if ($('hangar-mail').innerHTML !== html) $('hangar-mail').innerHTML = html;
  $('hangar').classList.toggle('has-mail', !!html);
  room.showMail(newCount(career));
  const n = newCount(career), tag = $('hangar-tags').querySelector('[data-tag="mail"]');
  if (tag) { tag.classList.toggle('mail', n > 0); tag.innerHTML = `${n ? `Computer: ${n} message${n === 1 ? '' : 's'}` : 'Computer'} <b class="key-only">${PLACES.mail[1]}</b>`; }
}

/** Somebody has written: a card over whatever is open says so, until you read it or leave it for later. */
function tellOfMail() {
  const list = isThere('mail') ? news(career) : [];
  $('hangar-news').innerHTML = list.length ? mailCard(career, list) : '';
  $('hangar-news').classList.toggle('show', !!list.length);
  state.card = list.length ? performance.now() : null;
  if (!list.length) return;
  audio.mail();
  $('hangar-news').querySelector('button').focus();
}
/** The card goes, and doesn't come back for these. A button pressed as it came up was meant for something else. */
function putCardAway() {
  if (state.card === null || performance.now() - state.card < CARD_DEAF) return false;
  state.card = null;
  $('hangar-news').classList.remove('show');
  $('hangar-news').innerHTML = '';
  told(career);
  saveCareer(career);
  return true;
}
const CARD_DEAF = 500;

/** What a place says of itself in the list, and in the prompt when you stand at it. */
const noteOf = (kind) => { const n = kind === 'mail' ? newCount(career) : 0; return n ? `${n} message${n === 1 ? '' : 's'} waiting` : PLACE_NOTES[kind] ?? ''; };

/** Every place there is now, for the page that lists them. */
const placesNow = () => Object.entries(PLACES).filter(([kind]) => kind !== 'leave' && isThere(kind)).map(([kind, [label]]) => /** @type {[string, string, string]} */ ([kind, label, noteOf(kind)]))
  .sort((a, b) => Number(b[0] === 'mail' && newCount(career) > 0) - Number(a[0] === 'mail' && newCount(career) > 0)).concat([['leave', 'Main menu', 'Your career is saved as you go']]);

/** The engine bench: the plan on it (engineBench.js), over the engine in pieces (benchView.js). */
const enginePanel = () => ['Engine bench', benchPage(career), benchHead(career)];

/* ---------- The boards in the room ---------- */

/** How many of the events to come the board in the room has room for. */
const ON_BOARD = 14;
/** What is coming up, on the calendar's board in the room. */
function showCalendarSign() {
  const s = career.season, next = nextEvent(s), short = (e) => `${dateOf(e.day)} ${MONTHS[monthOf(e.day)].name.slice(0, 3)}`;
  room.showBoard({ title: `TODAY: ${todayText(s).toUpperCase()}`, rows: s.calendar.slice(s.at, s.at + ON_BOARD).map((e) => ({ text: `${short(e)}  ${shortName(e)}`, how: resultText(s, e) || (e.in ? 'Signed up' : ''), state: e === next ? 'now' : e.dns ? 'done' : '', scores: !isOpen(e) })) });
}

/** The season on the wall: the top of your league and you. */
function showSeasonSign() {
  const s = career.season, { league, place, rank } = standingOf(s), table = leagueTable(s, league);
  const rows = table.map((r, i) => ({ place: i + 1, who: racerName(r.id), points: r.points, me: r.id === YOU })).filter((r, i) => i < (place <= 5 ? 5 : 4) || r.me);
  room.showSeason({ name: LEAGUES[league].name.toUpperCase(), rows, foot: `SEASON ${s.n}   ${todayText(s).toUpperCase()}   RANKED ${ordinal(rank).toUpperCase()}` });
}

function showHomeMap() {
  const t = trackDef(career.home), times = career.times[t.id];
  room.showMap({ name: t.name.toUpperCase(), points: t.controlPoints, open: !!t.open, lines: [times ? `BEST ${formatTime(times.best)}` : 'NO TIME YET'] });
}

/* ---------- The workbench ---------- */

let podStale = 0;                        // the bench changed the pod: rebuild it once the slider rests
function onInput(e) {
  // The build button follows the name without drawing the panel again, which would take a click on it away.
  if (e.target.dataset?.bench === 'name') { $('hangar-panel').querySelector('[data-do="buildit"]').disabled = !nameEngine(career, e.target.value); return; }
  const path = e.target.dataset?.look;
  if (!path) return;
  const [, , , type, opts] = SPEC_SCHEMA.find((s) => s[1] === path);
  let v = e.target.value;
  if (type === 'range') v = parseFloat(v);
  if (type === 'number') { v = parseInt(v, 10); if (!Number.isFinite(v)) return; v = Math.min(opts[1], Math.max(opts[0], v)); }
  const look = clone(career.look), [part, field] = path.split('.');
  look[part][field] = v;
  career.look = look;
  saveCareer(career);
  showValue($('hangar-panel'), benchValue(path, v), isColour(path) ? v : undefined);
  podStale = 0.15;
  preview(null);
}
function onChange(e) {
  if (!e.target.matches('select')) return;
  if (e.target.dataset.bench === 'stand') { actions.stand(e.target.value); $('hangar-panel').querySelector('[data-bench="stand"]')?.focus(); } else e.target.blur();
}

/* ---------- Clicks ---------- */

/** @type {Record<string, (id?: string, mouse?: boolean) => any>} */
const actions = {
  close: () => closePanel(),
  leave: () => handlers.leave(),
  tournext: () => { if (!nextStop(career)) { focusFirst(); showMail(); } },
  mailread: () => { if (putCardAway()) openPanel('mail', INBOX); },
  maillater: () => { if (!putCardAway()) return; if (state.panel) focusFirst(); feet(); },
  tourskip: () => { endTour(); openPanel(null); showMail(); feet(); },
  list: () => openPanel('list'),
  numbers: () => { toggleNumbers(); renderPanel(); preview(null); },
  open: (id) => openPanel(id),
  slot: (id) => openPanel('slot', id || null),
  fit: (id) => {
    const [slot, part] = id.split(':'), item = career.items.find((it) => it.id === part) ?? 'none';
    fitNow(slot, part, changeFrom(career, item, slot), item === 'none' ? 'Taken off' : `Fitted ${itemTitle(item)}`);
  },
  repair: (id) => changed(repairPart(career, id), true),
  replace: (id) => changed(replacePart(career, id), true),
  fix: () => changed(fixPod(career), true),
  pack: (id) => changed(packPart(career, id)),
  packpod: (id) => changed(packPod(career, id || null)),
  usespare: () => changed(switchToSpare(career), true),
  shopfor: (id) => openPanel('mail', id),
  pod: (id) => { pick.pod = id; savePick(); renderPanel(); preview(null); },
  table: (id) => actions.page(id),
  callout: (id) => showEvent(career.season.calendar[Number(id)]),
  desk: () => showEvent(litEvent() ?? nextEvent(career.season), true),
  page: (id) => { state.page = id; if (id === 'calendar') openCalendar(career); renderPanel(); $('hangar-panel').scrollTop = 0; },
  prize: (id) => { state.page = 'calendar'; changed(choosePrize(career, career.prizes.owed[0], ...id.split(':')), true); $('hangar-panel').scrollTop = 0; },
  wear: (id) => { wearTitle(career.season, id || null); changed({ ok: true, text: id ? `You go by ${TITLES.find((t) => t.key === id).name}` : 'No title worn' }); },
  seasongo: () => handlers.seasonRace(pick.pod),
  mail: () => openPanel('mail', INBOX),
  msgcal: (id) => { openPanel('board'); showEvent(career.season.calendar[Number(id)]); },
  msgterms: (id) => { openPanel('sponsors'); openSponsors('makers'); lightNext('sponsors:makers', `${id}:cash`); renderPanel(); preview(null); },
  joinspecial: (id) => { const result = joinSpecial(career, id); if (result.ok) { state.page = 'calendar'; openCalendar(career, result.event); } changed(result, true); $('hangar-panel').scrollTop = 0; },
  roadwork: () => openPanel('pods', 'road'),
  podsale: () => openPanel('mail', 'makers'),
  putback: () => changed(restore(career, career.pod.id), true),
  skipyes: () => {
    const event = nextEvent(career.season), { name } = eventInfo(event), dns = isLate(career.season, event), done = skipLeagueEvent(career);
    openCalendar(career);
    if (!done) { changed({ ok: true, text: dns ? `${name}: DNS` : `You are out of the ${name}` }); $('hangar-panel').scrollTop = 0; return; }
    const { season, deal, open } = done;
    changed({ ok: true, text: [season ? `Season ${season.n} is over: ${ordinal(season.place)} in the ${LEAGUES[season.league].name}` : dns ? `${name}: DNS` : open ? 'Skipped' : 'Skipped: the league raced without you', ...deal].join('. ').replaceAll('..', '.') });
    $('hangar-panel').scrollTop = 0;
    if (season) handlers.seasonOver(season);
  },
  sethome: (id) => { setHome(career, id); changed({ ok: true, text: `${trackDef(id).name} is home` }); },
  test: (id) => handlers.testRun(id, canRace(career) ? pick.pod : 'loaner'),
  openup: (id) => openPanel('build', null, id),
  hire: (id) => { hireCrew(career, id); changed({ ok: true, text: `${crewDef(id).name}: hired` }); },
};
/** What is bought one of a kind: the next one in the list takes its place under the button, so a double press must not buy that too. */
const ONE_OFFS = new Set(['buyfit', 'buyused', 'buywreck']), BUY_DEAF = 500;
let boughtAt = -Infinity;
// The shops', the sponsors board's and the pods page's own buttons: buying, selling and signing change the career, the rest only the page.
for (const [name, act] of Object.entries({ ...shopActions, ...sponsorActions, ...podActions, ...inboxActions })) {
  actions[name] = (id) => {
    if (ONE_OFFS.has(name) && performance.now() - boughtAt < BUY_DEAF) return;
    const at = $('hangar-panel').scrollTop, result = act(career, id);
    if (ONE_OFFS.has(name) && result?.ok) boughtAt = performance.now();
    if (result?.challenge) { saveCareer(career); handlers.challenge(result.challenge); return; }
    if (result?.text) { changed(result, true); $('hangar-panel').scrollTop = at; return; }
    renderPanel();
    preview(null);
    if (isList($('hangar-panel'))) return;
    if (result === 'page') {
      // The button that turned the page may not be on the new one: on to its categories, or the row along the top.
      if (focused() === document.body) ($('hangar-panel').querySelector('.categories .on') ?? $('hangar-panel').querySelector('.setting-row .on'))?.focus();
      $('hangar-panel').scrollTop = 0;
    } else { $('hangar-panel').querySelector(`[data-do="add"][data-id="${id}"], [data-do="drop"][data-id="${id}"]`)?.focus({ preventScroll: true }); $('hangar-panel').scrollTop = at; }
  };
}
// Turning to the messages by the computer's tabs reads them too.
const turnSite = actions.site;
actions.site = (id) => { if (id === INBOX) { readMail(); renderPanel(); } else turnSite(id); };
// The calendar's: signing up and pulling out change the career.
for (const [name, act] of Object.entries(calendarActions)) {
  actions[name] = (id, mouse) => {
    const result = act(career, id, mouse);
    if (result?.do) actions[result.do](result.id);
    else if (result?.go) {
      if (result.text) toast(result.text);
      saveCareer(career);
      if (result.go === 'race') actions.seasongo(); else { refresh(); showEvent(litEvent(), true); }
    } else if (result?.text) changed(result);
    else renderPanel();
  };
}
// So does the engine bench: building, repairing and selling change the career, the rest only the plan.
for (const [name, act] of Object.entries(benchActions)) {
  actions[name] = (id) => {
    const at = $('hangar-panel').scrollTop, result = act(career, id);
    if (name === 'fire') { audio.unlock(); audio.testFire(benchSound(career)); benchView.fire(); }
    if (result?.text) changed(result, true);
    else { renderPanel(); preview(null); showOnStand(); }
    $('hangar-panel').scrollTop = at;
  };
}

/** Square, or B, while you walk about: what the repair button along the bottom does, or why it can't. */
function mend() {
  if (!fixCost(career)) toast('Your frame needs no repairs');
  else if (!budget(career)) toast('You have no money for repairs');
  else actions.fix();
}

/** Fits a part and says what it did for the pod. */
function fitNow(slot, id, change, text) {
  const ok = fitPart(career, slot, id);
  const best = [...change.better.slice(0, 2), ...change.worse.slice(0, 1)].map((r) => r.text).join(', ');
  changed({ ok, text: ok ? `${text}${best ? `: ${best}` : ''}` : 'That part doesn\'t go there' }, true);
}

function onClick(e) {
  const button = e.target.closest('[data-do]');
  if (!button || button.disabled) return;
  if (button.dataset.do === 'pick') { pressRow($('hangar-panel'), button, e.detail > 0); return; }
  const { ...what } = button.dataset, was = button.getBoundingClientRect(), inPanel = $('hangar-panel').contains(button);
  const event = inPanel && button.closest('.cal-acts') ? litEvent() : null;
  actions[what.do]?.(what.id, e.detail > 0);
  if (event && state.open && state.panel && !['season', 'board'].includes(state.panel)) { takeDetour(event); renderPanel(); }
  if (inPanel) keepPlace(was);
}

/* ---------- Tags and the bar along the bottom ---------- */

function renderTags() {
  const at = $('hangar-tags').contains(focused()) ? focused().dataset.tag : null;
  $('hangar-tags').innerHTML = SLOTS.map(([slot, label]) => {
    const item = fittedItem(career, slot), none = career.fitted[slot] === 'none';
    const cond = item ? `<b class="${condClass(item.cond)}">${percent(item.cond)}</b>` : none ? '<b>none</b>' : '<b class="bad">empty</b>';
    return `<button class="tag" data-tag="${slot}" data-do="slot" data-id="${slot}">${escapeHtml(label.replace(' and reheat', '').replace('Fuel t', 'T').replace(' injection', ''))} ${cond}</button>`;
  }).join('') + Object.entries(PLACES).filter(([kind]) => isThere(kind)).map(([kind, [label, key]]) => `<button class="tag place" data-tag="${kind}" data-do="open" data-id="${kind}">${label} <b class="key-only">${key}</b></button>`).join('');
  if (at) $('hangar-tags').querySelector(`[data-tag="${at}"]`)?.focus();
}

/** The next season event, and whether your pod is let in. */
function nextNote() {
  const s = career.season, event = nextEvent(s), { name } = eventInfo(event), faults = missingSlots(career).length ? [] : entryFaults(garageSpec(career), eventEntry(s));
  return `${event.in ? 'Signed up for' : 'Next on'}: ${escapeHtml(name)}, ${whenText(s, event)}.${faults.length ? ` <span class="cost">Your frame can't enter: ${escapeHtml(faults.map((f) => f.text[0].toLowerCase() + f.text.slice(1)).join(' '))}</span>` : ''}`;
}

function renderBar() {
  const cost = fixCost(career), n = career.shop.racesLeft, had = $('hangar-bar').contains(focused());
  const more = onRoad(career.season) ? `Winnings so far: ${credits(career.season.run.purse)}, paid at the end.` : `${nextNote()} New junk yard ads in ${n} race${n === 1 ? '' : 's'}.`;
  $('hangar-bar').innerHTML = `<span class="purse">${credits(career.credits)}</span><span class="sub">${escapeHtml(podSummary(career))} ${more}</span>`
    + (cost ? `<button data-do="fix"${budget(career) ? '' : ' disabled'}>${fixLabel(career, cost)} <b class="key-only">[B]</b><b class="pad-only">[Square]</b></button>` : '')
    + '<button data-do="list">Go to <b class="key-only">[Tab]</b><b class="pad-only">[Triangle]</b></button><button data-do="leave">Main menu <b class="key-only">[Esc]</b><b class="pad-only">[Options]</b></button>';
  if (had) $('hangar-bar').querySelector('button:not(:disabled)')?.focus();
}

/**
 * Puts each slot's tag just above or below its part, with a line to it. Tags that would cover one another step
 * further out. Places have theirs on them.
 */
const ABOVE = new Set(['nozzle', 'airBrakes', 'compressor', 'hull', 'engines']);
function placeTags() {
  const points = room.tagPoints(), left = state.panel ? $('hangar-panel').offsetWidth + 8 : 8;
  const right = innerWidth - $('hangar-stats').offsetWidth - 24;
  const tags = [...$('hangar-tags').children].map((el) => ({ el, id: el.dataset.tag, p: points[el.dataset.tag], w: el.offsetWidth }));
  const lines = [];
  const walking = onFoot(), show = onTour() && !state.panel && !tourLooksAway();
  for (const above of [true, false]) {
    const placed = [], step = above ? -28 : 28;
    for (const t of tags.filter((x) => !PLACES[x.id] && ABOVE.has(x.id) === above).sort((a, b) => a.p.x - b.p.x)) {
      t.el.classList.toggle('hide', !show);
      if (!show) continue;
      const x = Math.max(left, Math.min(right - t.w, t.p.x - t.w / 2));
      let y = above ? t.p.y - 62 : Math.min(t.p.y + 46, innerHeight - 84);
      while (placed.some((o) => x < o.x + o.w + 6 && o.x < x + t.w + 6 && Math.abs(o.y - y) < 27)) y += step;
      placed.push({ x, y, w: t.w });
      t.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      lines.push(`M${(x + t.w / 2).toFixed(1)} ${(y + (above ? 24 : 0)).toFixed(1)}L${t.p.x.toFixed(1)} ${t.p.y.toFixed(1)}`);
    }
  }
  for (const t of tags.filter((x) => PLACES[x.id])) {
    const x = Math.max(left, Math.min(right - t.w, t.p.x - t.w / 2));
    t.el.style.transform = `translate(${x.toFixed(1)}px, ${Math.max(8, t.p.y - 12).toFixed(1)}px)`;
    // On foot a tag is only there while its place is in view, and gives way to the prompt once you are at it.
    const off = walking && (t.p.x < 0 || t.p.x > innerWidth || (aimed?.spot.kind === t.id && state.aiming));
    t.el.classList.toggle('hide', !!state.panel || !t.p.front || off);
  }
  $('hangar-lines').firstElementChild.setAttribute('d', lines.join(''));
}

/* ---------- Stats, before and after ---------- */

/** what: 'item:<owned id>', 'offer:<id>' (shops.js), 'basket', 'deal:<maker>', 'works:<maker>', 'pod:<which>' (podPage.js), 'prize:<slot>:<part>', 'none', 'repair', or null for the pod as it is. */
function preview(what) {
  let after = null, name = '';
  if (what === null && isList($('hangar-panel'))) what = litPreview();
  const [kind, id, part] = (what ?? '').split(':');
  const offer = kind === 'offer' ? findOffer(career, what.slice('offer:'.length)) : null;
  if (kind === 'basket') { after = basketSpec(career); name = 'with everything in the basket'; }
  else if (kind === 'deal') { after = dealSpec(career, id); name = `with ${BRANDS[id].name}'s parts`; }
  else if (kind === 'works') { after = worksPodSpec(career, id); name = `in ${BRANDS[id].name}'s works frame`; }
  else if (kind === 'pod') { after = podSpec(career, what.slice('pod:'.length)); name = 'this frame'; }
  else if (['item', 'offer', 'prize'].includes(kind)) {
    const item = kind === 'prize' ? { slot: id, part, cond: 1 } : offer ?? career.items.find((it) => it.id === id);
    if (item) { after = specWith(career, item.slot, item); name = `with the ${itemTitle(item)}`; }
  } else if (kind === 'none') { after = specWith(career, id, 'none'); name = 'without them'; }
  else if (kind === 'repair') {
    const item = fittedItem(career, id);
    if (item) { after = specWith(career, id, repaired(item)); name = 'once it is repaired'; }
  }
  renderStats(after, name);
}

/** The rating entry limits go by, next to your league's limit. */
function asNewLine(spec) {
  const { limit } = leagueEntry(career.season), rating = ratingAsNew(spec);
  return `${rating} with its parts as new.${limit ? ` <span class="${rating > limit ? 'cost' : ''}">Your league's limit is ${limit}.</span>` : ''}`;
}

function renderStats(after, name) {
  const loaner = !after && ['season', 'board', 'home'].includes(state.panel) && (pick.pod === 'loaner' || !canRace(career));
  const spec = loaner ? LOANER_SPEC : garageSpec(career);
  const now = podStats(spec, 1), then = after ? podStats(after, 1) : null;
  const at = (v) => Math.max(0, Math.min(100, 50 + ((v - 1) / STAT_RANGE) * 50));
  const rates = podRating(spec), gained = after ? podRating(after) - rates : 0;
  const speeds = then ? topSpeedKmh(then) - topSpeedKmh(now) : 0;
  let html = `<h1>${escapeHtml(loaner ? 'The loaner' : career.pod.name)}</h1><div class="sub">${then ? `Now, and ${escapeHtml(name)}` : 'Against a frame on new stock parts (the middle line)'}</div>
    <div class="top-speed"><b>${rates + gained}</b> frame rating${gained ? ` <span class="${gained > 0 ? 'gain' : 'cost'}">${gained > 0 ? '+' : ''}${gained}</span>` : ''}</div>${loaner ? '' : `<div class="sub">${asNewLine(after ?? spec)}</div>`}
    <div class="top-speed"><b>${topSpeedKmh(then ?? now)}</b> km/h flat out${speeds ? ` <span class="${speeds > 0 ? 'gain' : 'cost'}">${speeds > 0 ? '+' : ''}${speeds}</span>` : ''}</div>`;
  for (const [title, bars] of STAT_GROUPS) {
    html += `<h2>${title}</h2>`;
    for (const [key, label] of bars) {
      const a = at(now[key]), b = then ? at(then[key]) : a, moved = then && Math.abs(then[key] / now[key] - 1) >= 0.005;
      const text = (st) => (key === 'redLine' ? percent(st.redLineHeat) : `${st[key] >= 1.005 ? '+' : ''}${Math.round((st[key] - 1) * 100)}%`);
      const good = moved && then[key] > now[key];
      html += `<div class="stat${moved ? (good ? ' up' : ' down') : ''}"><label>${label}</label><div class="bar">
        <i class="fill" style="left:${Math.min(50, a)}%;width:${Math.abs(a - 50)}%"></i>${moved ? `<i class="move" style="left:${Math.min(a, b)}%;width:${Math.max(2, Math.abs(b - a))}%"></i>` : ''}<i class="tick"></i></div>
        <span class="val">${moved ? `${text(now)} &#8594; ${text(then)}` : text(now)}</span></div>`;
    }
  }
  $('hangar-stats').innerHTML = html;
}

/* ---------- Every frame ---------- */

/** The hangar's keys. Returns nothing: it uses them all. */
export function hangarKeys(pressed) {
  if (!state.open) return;
  if (state.card !== null) {
    // The keyboard's Enter presses the lit button itself, and so does Cross.
    if (pressed.has('Escape') || pressed.has('Backspace')) actions.maillater();
    else if (pressed.has('KeyM')) actions.mailread();
    else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].some((k) => pressed.has(k))) /** @type {any} */ ([...$('hangar-news').querySelectorAll('button')].find((b) => b !== focused())).focus();
    return;
  }
  if (state.panel === 'list' && pressed.has('KeyG')) { closePanel(); return; }
  if (state.panel && !onTour() && isList($('hangar-panel')) && listKeys($('hangar-panel'), pressed)) return;
  if (state.panel && !onTour() && isCalendar($('hangar-panel'))) {
    const used = calendarKeys($('hangar-panel'), pressed, career.season);
    if (used === 'draw') renderPanel(); else if (used && used !== true) used.click();
    if (used) return;
  }
  if (pressed.has('Escape') || pressed.has('Backspace')) {
    if (onTour()) { endTour(); showMail(); feet(); } else if (!closePanel() && pressed.has('Escape')) handlers.leave();     // Backspace and Circle only close
    return;
  }
  if (pressed.has('KeyM') && !onTour() && isThere('mail')) { openPanel('mail', INBOX); return; }
  const walking = onFoot();
  if (pressed.has('KeyG') || (walking && pressed.has('Tab'))) { if (!onTour()) openPanel('list'); return; }
  if (walking && pressed.has('KeyB')) { mend(); return; }
  if (walking && (pressed.has('KeyE') || pressed.has('Enter')) && aimed) { openSpot(aimed.spot); return; }
  for (const [code, place] of Object.entries(PLACE_KEYS)) if (pressed.has(code) && isThere(place)) { openPanel(place); return; }
  if (walking) return;                                      // the arrows look round: walkFrame
  const turn = pressed.has('PageDown') ? 1 : pressed.has('PageUp') ? -1 : 0;
  if (turn && state.panel) { turnPage(turn); return; }
  const across = pressed.has('ArrowRight') ? 1 : pressed.has('ArrowLeft') ? -1 : 0;
  const along = across || (pressed.has('ArrowDown') || pressed.has('Tab') ? 1 : pressed.has('ArrowUp') ? -1 : 0);
  if (!along) return;
  const panel = $('hangar-panel');
  if (state.panel && !onTour() && isList(panel)) {
    const lines = listStops(panel), now = lines.includes(focused()) ? focused() : lines.find((b) => b.classList.contains('on')), k = lines.indexOf(now);
    if (lines.length) moveTo(scrollerOf(panel), lines, now, lines[(k + along + lines.length) % lines.length], along);
    return;
  }
  const at = focused(), inRow = at?.closest?.('.setting-row');
  // The page has been scrolled away from the highlight: bring that along before anything else.
  if (across && !onTour() && panel.contains(at) && !inView(panel, at)) { moveTo(panel, panelStops(at), at, null, 0); return; }
  if (across && $('hangar-panel').contains(at) && adjust(at, across)) { at.focus(); return; }
  if (across && inRow) {
    /** @type {any[]} */
    const buttons = [...inRow.querySelectorAll('button:not(:disabled)')];
    const next = buttons[(buttons.indexOf(at) + across + buttons.length) % buttons.length];
    const { do: action, id } = next.dataset;
    next.focus();
    next.click();
    $('hangar-panel').querySelector(`[data-do="${action}"][data-id="${id}"]`)?.focus();
    return;
  }
  // With a panel open the arrows stay in it. On the tour they go round the name tags, left to right.
  const stops = state.panel
    ? panelStops(at)
    : [...$('hangar-tags').querySelectorAll('.tag:not(.hide)')].sort((a, b) => a.getBoundingClientRect().x - b.getBoundingClientRect().x)
      .concat([...$('hangar-bar').querySelectorAll('button:not(:disabled)')]);
  if (onTour()) stops.unshift(...$('hangar-tour').querySelectorAll('button'));
  else if (!pressed.has('Tab')) { moveTo(panel, stops, at, nextButton(stops, at, across, across ? 0 : along), across ? 0 : along); return; }
  const k = stops.indexOf(at);
  stops[k < 0 ? (along > 0 ? 0 : stops.length - 1) : (k + along + stops.length) % stops.length]?.focus();
}

/** L1 and R1: the next page of a panel that has them, by the row along its top. */
function turnPage(step) {
  const buttons = [...$('hangar-panel').querySelectorAll('.list-top .setting-row button:not(:disabled)')];
  /** @type {any} */ (buttons[(buttons.findIndex((b) => b.classList.contains('on')) + step + buttons.length) % buttons.length])?.click();
}

/* ---------- On foot ---------- */

const DRAG_TURN = 0.0045;                // radians a pixel
let drag = null, wasDrag = false;        // the mouse button held to look round, and whether the last press was one
const dragged = { x: 0, y: 0 };          // how far it has turned you since the last frame
let aimed = null, aimWait = 0;           // what you would use now ({ spot, object }), and the time to look again

/** One frame of walking, from whatever is asking for it, and what is in front of you. */
function walkFrame(dt) {
  const { left, right } = padSticks(), key = (more, less) => (isDown(...more) ? 1 : 0) - (isDown(...less) ? 1 : 0);
  const move = { ahead: left.y + key(['KeyW'], ['KeyS']), right: left.x + key(['KeyD'], ['KeyA']) };
  const look = { right: right.x + key(['ArrowRight'], ['ArrowLeft']), up: right.y + key(['ArrowUp'], ['ArrowDown']) };
  // Moving yourself, what counts is what you face. Moving only the mouse, it is what the mouse is on.
  if (move.ahead || move.right || look.right || look.up || dragged.x || dragged.y || padInHand()) state.aiming = true;
  else if (mouseAt) state.aiming = false;
  stepWalk(dt, move, look, dragged, room.solids());
  dragged.x = dragged.y = 0;
  aimWait -= dt;
  if (!state.aiming || aimWait > 0) return;
  aimWait = 0.08;
  setAim(room.aim());
}

function setAim(found) {
  aimed = found;
  room.hover(found);
  showAim();
}

/** The prompt: what the thing in front of you is, and the button for it. */
function showAim() {
  const spot = onFoot() ? aimed?.spot : null;
  let what = '';
  if (spot?.kind === 'slot') {
    const spare = career.items.find((it) => it.id === spot.item);
    const spares = sparesHere(career, spot.slot).length;
    what = spare ? `${escapeHtml(itemTitle(spare))} <span>${onRoad(career.season) ? 'packed' : 'on the rack'}</span>` : spot.rack ? `${escapeHtml(slotName(spot.slot))} rack <span>${spares || 'No'} spare${spares === 1 ? '' : 's'}</span>` : `${escapeHtml(slotName(spot.slot))} <span>${escapeHtml(slotNote(career, spot.slot))}</span>`;
  } else if (spot) what = `${PLACES[spot.kind][0]} <span>${escapeHtml(noteOf(spot.kind))}</span>`;
  const html = what && `<b>${padInHand() ? 'Cross' : state.aiming ? 'E' : 'Click'}</b>${what}`;
  if (html !== shownAim) $('hangar-use').innerHTML = shownAim = html;
  $('hangar-use').classList.toggle('show', !!what);
}
let shownAim = '';

let mouseAt = null;
export function drawHangarFrame(dt) {
  // The credits sign counts to what you have now.
  if (state.shownCredits !== career.credits || !signShown) {
    const left = career.credits - state.shownCredits, step = Math.sign(left) * Math.max(1, Math.abs(left) * Math.min(1, dt * 4));
    state.shownCredits = Math.abs(left) <= Math.abs(step) ? career.credits : Math.round(state.shownCredits + step);
    room.showSign(`${state.shownCredits.toLocaleString('en-GB')} CR`);
    signShown = true;
  }
  const page = $('hangar').classList;
  page.toggle('on-pad', padInHand());
  feet();
  if (onFoot()) walkFrame(dt);
  page.toggle('aiming', state.aiming);
  if (podStale > 0) { podStale -= dt; if (podStale <= 0) room.showPod(garageSpec(career)); }
  if (mouseAt) {
    const found = room.spotAt(mouseAt.x, mouseAt.y);
    if (!onFoot()) room.hover(found);
    else if (!state.aiming) setAim(found);
    renderer.domElement.style.cursor = found ? 'pointer' : '';
    mouseAt = null;
  }
  // A page that fills the screen covers the whole room, so there is no need to draw it, unless the room is to be seen beside it.
  const panel = $('hangar-panel'), beside = overRoom(panel), covered = !!state.panel && fills(panel) && !beside;
  if (state.panel && fills(panel)) takePictures(panel);
  room.setInset(beside ? /** @type {any} */ (panel.querySelector('.list-rows')).offsetWidth : 0, $('hangar-stats').offsetWidth);
  const bench = state.panel === 'build';
  if (bench) room.setInset(0, 0);
  room.showStand(isThere('build') && !bench);
  if (!covered) room.drawHangar(dt);
  if (bench) benchView.draw(dt, benchPieces(career), $('hangar-panel'));
  placeTags();
  if (onTour()) light();
}
let signShown = false;
