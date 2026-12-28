/**
 * The hangar: the career's home. You walk about in it (hangarWalk.js), with a controller, the keys or the mouse, and
 * everything a career does starts by using, or clicking, a thing in the room
 * (hangarScene.js draws it): the parts on your pod and the spares on the racks to fit and repair them, the
 * season board for the next race, the calendar to plan the season and sign up (calendarPage.js), the workbench for trims and paint, your home track's map, the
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
import { SLOTS, PARTS, TRIMS, describeStats, partStats, startCondition } from '../shared/parts.js';
import { withShape } from '../shared/shapes.js';
import { garageSpec, specWith, spareItems, fittedItem, isFreePart, itemStats, repairCost, replacementPrice, replacementPart, fixCost, itemTitle, sellPrice, setCond } from '../shared/garage.js';
import { findOffer } from '../shared/shops.js';
import { canRace, missingSlots, skipLeagueEvent, joinSpecial, specialTrouble, dnsCost, cupPod, fitPart, canFit, budget, tabLimit, repairPart, replacePart, fixPod, sparesHere, packedItems, packPart, packPod, spareTrouble, sparePod, spareReady, switchToSpare, PACK_MAX, SPARE_FROM, prizeChoices, choosePrize, homeCost, visitCost, setHome, FREE_TRACK, hireCrew, LOANER_SPEC } from '../shared/career.js';
import { CREWS, crewDef } from '../shared/crew.js';
import { billsPaid, feePayer, isSealed } from '../shared/deals.js';
import { viewOf } from '../shared/podBays.js';
import { table } from '../shared/tournament.js';
import { openDuel, openInvites } from '../shared/callouts.js';
import { BRANDS } from '../shared/brands.js';
import { cupDef } from '../shared/cups.js';
import { YOU, LEAGUES, LEAGUE_SIZE, MOVERS, TITLES, cupPoints, EVENT_POINTS, leagueTable, leagueOf, ranking, standingOf, eventInfo, eventEntry, eventPay, specialEntry, specialState, isSeries, leagueEntry, entryFee, isOpen, onRoad, outlook, rivals,
  titleOf, wonTitles, wearTitle, isContested } from '../shared/season.js';
import { racerDef } from '../shared/racers.js';
import { entryChecks, entryFaults } from '../shared/entry.js';
import { podStats, podRating, ratingAsNew, compareBuilds, topSpeedKmh, STAT_GROUPS, STAT_RANGE } from '../shared/podBuild.js';
import { TRACKS, trackDef, trackTags, isSprint } from '../shared/tracks.js';
import { SPEC_SCHEMA, clone } from '../shared/podPresets.js';
import { formatTime } from '../shared/utils.js';
import { loadCareer, saveCareer } from './careerStore.js';
import { slotName, credits, condClass, row, changeLines, partHead, changeFrom } from './partCards.js';
import { shopPage, shopActions, openSite, resetShops, basketSpec } from './shopPages.js';
import { sponsorPage, sponsorActions, openSponsors, dealSpec, worksPodSpec } from './sponsorPage.js';
import { podPage, podActions, openPods, podSpec } from './podPage.js';
import { isList, lightRow, listKeys, listPlace, listStops, litPreview, pressRow, scrollerOf, settle, toggleNumbers } from './listPage.js';
import { calendarPage, calendarActions, calendarKeys, isCalendar, openCalendar, settleCalendar, shortName, calloutText, whenText, awayText, todayText, resultText } from './calendarPage.js';
import { dateOf, lastDay, monthOf, nextAt, nextEvent, isLate, MONTHS } from '../shared/calendar.js';
import { isBodySlot } from '../shared/legends.js';
import { modelOf } from '../shared/roadMachines.js';
import { roadMachines, hasModel, restorePrice, restore } from '../shared/roadWork.js';
import { SPECIALS, keyTo } from '../shared/specials.js';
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

const PLACES = { season: ['Season', '7'], board: ['Calendar', 'R'], home: ['Home track', 'H'], shop: ['Junk yard', '1'], bench: ['Workbench', '2'], mail: ['Computer', '3'], crew: ['Crew', '4'], sponsors: ['Sponsors', '5'], pods: ['Frames', '6'], build: ['Engine bench', '8'], leave: ['Main menu', 'Esc'] };
/** The list of places says what each is for. */
const PLACE_NOTES = { season: 'Your next race, the league and the titles', board: 'Every event of the season, and what you are signed up for', home: 'Test runs against the clock', shop: 'Used parts, and selling yours', bench: 'Trims and paint', mail: 'New machines and parts, from every maker\'s showroom', crew: 'Who mends your frame', sponsors: 'Fly for a maker, or wear a sticker', pods: 'Your other frames, and legendary ones to win', build: 'Build an engine of your own' };
/** What there is at the road garage. */
const ROAD_PLACES = ['season', 'board', 'bench', 'leave'];
/** Is a place there now? At home all but the engine bench while it is shut. */
const isThere = (place) => (onRoad(career.season) ? ROAD_PLACES.includes(place) : place !== 'build' || ENGINE_BENCH.open);
const PLACE_KEYS = { KeyR: 'board', KeyH: 'home', Digit1: 'shop', Digit2: 'bench', Digit3: 'mail', Digit4: 'crew', Digit5: 'sponsors', Digit6: 'pods', Digit7: 'season', Digit8: 'build', Numpad1: 'shop', Numpad2: 'bench', Numpad3: 'mail', Numpad4: 'crew', Numpad5: 'sponsors', Numpad6: 'pods', Numpad7: 'season', Numpad8: 'build' };

const state = {
  open: false,
  panel: null,            // 'slot' | 'season' | 'board' (the season again, from its calendar) | 'shop' (the junk yard) | 'mail' | 'bench' | 'home' | 'crew' | 'build' (the engine bench) | 'sponsors' | 'pods' | 'list' (every place and part) | null (on foot)
  slot: null,             // the slot the slot panel is about
  item: null,             // the spare picked on the rack, lit in that panel
  choosing: false,        // the home panel: picking a track
  track: null,            // the home panel: the track it shows, or null for your home track
  page: 'next',           // the season panel: 'next' | 'event' (more on the next event) | 'pack' (what to take to a championship) | 'calendar' | 'special' (events your road machines open) | 'league', 'ranking' and 'titles' (the standings) | 'prize' (choosing one you are owed)
  skipping: false,        // the season panel: asked to skip, not yet sure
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
    if (isList($('hangar-panel'))) { if (type === 'focusin' && lightRow($('hangar-panel'), e.target)) preview(null); return; }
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
  state.choosing = false;
  career = loadCareer();
  state.shownCredits ??= career.credits;
  openBench(career);
  $('hangar').classList.add('show');
  refresh(true);
  room.stand();
  openPanel(panel);
  const duel = openDuel(career.season);
  if (duel) toast(calloutText(career.season, duel));
  // Someone new gets shown round (hangarTour.js).
  beginTour(career, { go: (open, view) => { openPanel(open); if (view) room.lookAt(view); } });
  feet();
  room.snap();
}

/** Walking about, with no panel or tour in the way? */
export const onFoot = () => state.open && !state.panel && !onTour();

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
  room.lightBay(state.panel === 'slot' ? state.slot : null);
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
  if (panel === 'mail') openSite(slot ? 'index' : 'makers', slot ?? '');
  Object.assign(state, { panel, slot, item, choosing: false, track: null, skipping: false, page: panel === 'board' ? 'calendar' : 'next' });
  if (panel === 'board') openCalendar(career);
  $('hangar-panel').classList.toggle('show', !!panel);
  $('hangar-panel').scrollTop = 0;
  $('hangar').dataset.panel = panel ?? '';
  if (panel !== 'list') room.lookAt(panel && panel !== 'slot' ? panel : 'pod', panel === 'slot' ? slot : null);
  room.lightBay(panel === 'slot' ? slot : null);
  renderPanel();
  preview(null);
  if (!panel) { focused()?.blur?.(); return; }
  if (fills($('hangar-panel'))) return;                                     // its lit line has the highlight already
  focusFirst();
  if (['season', 'board', 'build', 'sponsors'].includes(panel)) $('hangar-panel').scrollTop = 0;   // from the top: the season's Race button stays in view at the bottom
}

/** Closes the open panel and puts you back on your feet. Returns false if none was open. */
function closePanel() {
  if (!state.panel) return false;
  openPanel(null);
  feet();
  return true;
}

function focusFirst() {
  const panel = $('hangar-panel');
  (panel.querySelector('.picked button:not(:disabled)') ?? panel.querySelector('button.primary:not(:disabled)')
    ?? panel.querySelector('button:not(:disabled):not([data-do="close"])') ?? panel.querySelector('button'))?.focus();
}

/** The open panel's buttons to move between. A row of choices is one stop: the lit one. @returns {any[]} */
const panelStops = (at = null) => [...$('hangar-panel').querySelectorAll('button:not(:disabled), input, select')].filter((b) => !b.closest('.setting-row') || b.classList.contains('on') || b === at);

/** Buttons that open another page or take you on to one: the highlight starts at its top, not where the button was. */
const NEW_PAGE = new Set(['prize', 'joinspecial', 'skipyes']);
/**
 * After a button in the panel has done its work: if that took the button away, the highlight goes to the safe answer of
 * the question it asked, or to whatever is nearest to where it was. Without one Cross does nothing, which feels stuck.
 */
function keepPlace({ do: action, id }, was) {
  const panel = $('hangar-panel');
  if (!state.open || !state.panel || onTour()) return;
  if (isList(panel)) { settle(panel, listPlace(panel)); return; }
  if (isCalendar(panel)) { settleCalendar(panel); return; }
  if (panel.contains(focused())) return;
  const safe = panel.querySelector('[data-do="podno"], [data-do="leaveno"]');
  if (safe) safe.focus();
  else if (NEW_PAGE.has(action) || (action === 'page' && id === 'next')) { focusFirst(); if (action !== 'page') panel.scrollTop = 0; }
  else if (action === 'page' || action === 'table') /** @type {any} */ (panel.querySelector('.setting-row .on'))?.focus();
  else {
    const stops = panelStops().filter((b) => !['close', 'restore'].includes(b.dataset.do));      // never the one that undoes it, for money
    (nearestTo(stops, was) ?? /** @type {any} */ (panel.querySelector('button')))?.focus();
  }
}

/** Does the open page fill the screen, and see to its own highlight? */
const fills = (panel) => isList(panel) || isCalendar(panel);

function renderPanel() {
  const panel = $('hangar-panel');
  if (!state.panel) { panel.innerHTML = ''; return; }
  const at = focused(), key = panel.contains(at) ? `[data-do="${at.dataset.do}"]${at.dataset.id ? `[data-id="${at.dataset.id}"]` : ''}` : null;
  const list = LISTS[state.panel], was = listPlace(panel);
  if (list) { panel.innerHTML = list(career); settle(panel, was); return; }
  if (['season', 'board'].includes(state.panel) && state.page === 'calendar') { panel.innerHTML = calendarPage(career, seasonTabs()); settleCalendar(panel); return; }
  const [title, body, head = ''] = { slot: slotPanel, season: seasonPanel, board: seasonPanel, bench: benchPanel, home: homePanel, crew: crewPanel, build: enginePanel, sponsors: sponsorPanel, list: listPanel }[state.panel]();
  panel.innerHTML = `<div class="hangar-head"><h1>${escapeHtml(title)}</h1>${head}<button data-do="close">Close</button></div><div class="pad-only sub">Circle closes. The right stick scrolls${state.panel === 'slot' ? ', L1 and R1 go to the next part' : pageRow(body) ? ', L1 and R1 turn the pages' : ''}.</div>${body}`;
  if (key && at.dataset.do) panel.querySelector(`${key}:not(:disabled)`)?.focus();
  panel.querySelector('.track-list .on')?.scrollIntoView({ block: 'nearest' });   // a long list scrolls by itself
}

/** The panels that are lists, and fill the screen (listPage.js). */
const LISTS = { shop: shopPage, mail: shopPage, pods: podPage };
/** What the right stick scrolls, and where the highlight has to be in view. */
export const hangarScroller = () => $('hangar-panel').querySelector('.cal-side') ?? scrollerOf($('hangar-panel'));

/** The panels with pages, by the action of the row of buttons that turns them. */
const PAGE_ROWS = ['page', 'site', 'podtab'];
const pageRow = (html) => PAGE_ROWS.some((name) => html.includes(`setting-row"><button data-do="${name}"`));

/** Every place and part, for getting there without the walk. */
function listPanel() {
  const cost = fixCost(career), go = (act, id, label, note) => `<button data-do="${act}" data-id="${id}">${escapeHtml(label)}<span>${note}</span></button>`;
  return ['Go to', `<div class="menu-buttons">${Object.entries(PLACE_NOTES).filter(([kind]) => isThere(kind)).map(([kind, note]) => go('open', kind, PLACES[kind][0], escapeHtml(note))).join('')}</div>
    <h2>Your frame</h2>${cost ? `<button class="small" data-do="fix"${budget(career) ? '' : ' disabled'}>${fixLabel(cost)}</button>` : ''}
    <div class="menu-buttons">${SLOTS.map(([slot, label]) => go('slot', slot, label, slotNote(slot))).join('')}</div>
    <div class="menu-buttons"><button data-do="leave" class="back">Main menu</button></div>`];
}

/** What is in a slot and the condition it is in. */
function slotNote(slot) {
  const item = fittedItem(career, slot);
  return item ? `${escapeHtml(itemTitle(item))} <b class="${condClass(item.cond)}">${percent(item.cond)}</b>` : career.fitted[slot] === 'none' ? 'None' : '<b class="bad">Empty</b>';
}

const ON_ROAD = 'On the road you have what you packed. The frame has to meet the entry rules with it. What you take off comes along.';

/** One slot: what is on the pod, its repair, and every spare that could go there. */
function slotPanel() {
  const slot = state.slot, item = fittedItem(career, slot), off = (it) => (canFit(career, slot, it) ? '' : ' disabled');
  const spares = sparesHere(career, slot), road = onRoad(career.season);
  let on;
  if (item) {
    const { gains, costs } = describeStats(withShape(item.slot, item.part, itemStats(item)));
    const cost = repairCost(item);
    on = `<div class="card-part fitted"${cost ? ' data-preview="repair"' : ''}>${partHead(item)}${item.build ? '' : `<div class="blurb">${escapeHtml(PARTS[slot][item.part].blurb)}</div>`}
      <div class="against">The part itself, against stock:</div>${changeLines({ better: gains, worse: costs }, 'This is the baseline.')}`
      + (cost ? `<div class="against">Repaired to 100%:</div>${changeLines(repairGain(item), 'A stronger start to the next race.')}
        <button data-do="repair" data-id="${item.id}"${budget(career) ? '' : ' disabled'}>Repair · ${credits(cost)}</button>` : '') + '</div>';
  } else if (career.fitted[slot] === 'none') {
    on = `<div class="card-part fitted"><div class="part-name">None</div>${changeLines(asRows(describeStats(partStats(slot, PARTS[slot].none))))}</div>`;
  } else {
    const price = replacementPrice(career, slot);
    on = `<div class="card-part fitted"><div class="part-name">Empty</div><div class="cond bad">Scrapped in the crash. The frame can't race without one.</div>
      <button data-do="replace" data-id="${slot}"${price > budget(career) ? ' disabled' : ''}>Reconditioned ${escapeHtml(PARTS[slot][replacementPart(career, slot)].name)} · ${credits(price)}</button></div>`;
  }
  const cards = spares.map((it) => `<div class="card-part${it.id === state.item ? ' picked' : ''}" data-preview="item:${it.id}">${partHead(it)}
    <div class="against">On your frame:</div>${changeLines(changeFrom(career, it))}
    <button data-do="fit" data-id="${it.id}"${off(it)}>Fit</button></div>`);
  if (isFreePart(slot, 'none') && career.fitted[slot] !== 'none') {
    cards.push(`<div class="card-part" data-preview="none"><div class="part-name">None</div><div class="against">On your frame:</div>${changeLines(changeFrom(career, 'none', slot))}
      <button data-do="fit" data-id="none"${off('none')}>Take it off</button></div>`);
  }
  const stuck = isBodySlot(career.pod.body, slot) ? `<div class="sub">This is part of ${escapeHtml(career.pod.name)}, and stays on it.</div>` : isSealed(career, slot) ? `<div class="sub">This is ${escapeHtml(BRANDS[career.deal.maker].name)}'s own ${career.pod.works ? 'pod' : 'engine'}. It is sealed, and stays as it is while you fly for them.</div>` : road ? `<div class="sub">${ON_ROAD}</div>` : '';
  // A hull is the pod: there is never a spare one, only another to trade this one for.
  if (slot === 'hull') return ['Hull', `<h2>Your frame is built on</h2>${on}${stuck}` + (stuck ? '' : modelOf(item?.part) ? `<h2>From road to race</h2><div class="sub">A road machine is its hull, so it can't be traded in. Its race bodywork, and everything else that makes a racer of it, is on the frames page.</div><button class="small" data-do="roadwork">Road to race</button>` : `<h2>Trade it in</h2>
    <div class="sub">Its parts, paint and name move to the new hull. The old one takes ${credits(sellPrice(item))} off the price. To keep both, you need another frame and a bay for it.</div>
    <button class="small" data-do="shopfor" data-id="hull">See every hull for sale</button>`)];
  return [slotName(slot), `<h2>On the frame</h2>${on}<h2>${road ? 'Packed' : 'On the rack'}</h2>${stuck}${cards.join('') || `<div class="sub">${road ? 'Nothing for this slot.' : 'No spares for this slot.'}</div>`}`
    + (slot === 'engines' && item && !item.loan && isThere('build') ? `<h2>Build your own</h2><button class="small" data-do="openup" data-id="${item.id}">Work on it at the engine bench</button>` : '')
    + (road ? '' : `<h2>For sale</h2><button class="small" data-do="shopfor" data-id="${slot}">See every shop's parts for this slot</button>`)];
}
const asRows = ({ gains, costs }) => ({ better: gains, worse: costs });

/** A part as it would be with its repairs done. */
function repaired(item) {
  const out = clone(item);
  setCond(out, 1);
  return out;
}

/** What repairing a fitted part gives back: how the pod drives, and the Condition it starts a race with. */
function repairGain(item) {
  const now = garageSpec(career), after = specWith(career, item.slot, repaired(item));
  const change = compareBuilds(now, after), a = startCondition(now), b = startCondition(after);
  for (const zone of ['engine', 'cockpit']) if (b[zone] - a[zone] > 0.004) change.better.push({ text: `${zone === 'engine' ? 'engines start' : 'cockpit starts'} at ${percent(b[zone])}, not ${percent(a[zone])}` });
  return change;
}

/** The engine bench: the plan on it (engineBench.js), over the engine in pieces (benchView.js). */
const enginePanel = () => ['Engine bench', benchPage(career), benchHead(career)];

/** The sponsors board (sponsorPage.js). */
const sponsorPanel = () => ['Sponsors', sponsorPage(career)];



/* ---------- The season board ---------- */

const racerName = (id) => (id === YOU ? 'You' : racerDef(id).name);
const nameCell = (id) => { const title = titleOf(career.season, id); return `${escapeHtml(racerName(id))}${title ? `<div class="worn-title">${escapeHtml(title)}</div>` : ''}`; };

/** What the standings are of: pages of one tab. */
const STANDINGS = [['league', 'League'], ['ranking', 'Ranking'], ['titles', 'Titles']];
/** The season's pages, for row (partCards.js). */
function seasonTabs() {
  const tab = ['event', 'prize', 'pack'].includes(state.page) ? 'next' : STANDINGS.some(([id]) => id === state.page) ? 'league' : state.page;
  return /** @type {[string, any[], string]} */ (['page', [['next', 'Next race'], ['calendar', 'Calendar'], ['league', 'Standings'], ['special', 'Road cups']], tab]);
}

/** The season: the next race and whether your pod can enter it. The calendar, the league, the ranking of 60 and the titles have pages of their own. */
function seasonPanel() {
  const page = { next: nextPage, event: eventPage, pack: packPage, special: specialPage, league: leaguePage, ranking: rankingPage, titles: titlesPage, prize: prizePage }[state.page]();
  const standings = STANDINGS.some(([id]) => id === state.page) ? row('table', STANDINGS, state.page) : '';
  return [`Season ${career.season.n}${onRoad(career.season) ? ', on the road' : ''}`, `${row(...seasonTabs())}${standings}${page}`];
}

/** The next race and nothing else: where, what it takes to enter, whether your pod does, and which pod you go in. */
function nextPage() {
  const s = career.season, event = nextEvent(s), { name, tracks, special } = eventInfo(event), round = s.run?.t.round ?? 0, entry = eventEntry(s), wrecked = !!s.run?.wrecked, open = isOpen(event);
  const ready = cupPod(career, { wrecked, entry }) === 'garage', pod = ready ? pick.pod : 'loaner';
  const owed = career.prizes.owed[0];
  const list = tracks.map((id, i) => `<div class="track-row${i < round ? ' done' : ''}"><b>${tracks.length > 1 ? `${i + 1}. ` : ''}${escapeHtml(trackDef(id).name)}</b>${i === round && round ? ' <span class="tags">next</span>' : ''}</div>`).join('');
  const go = tracks.length > 1 ? `Race ${round + 1} of ${tracks.length}` : 'Race';
  const skip = round ? '' : state.skipping
    ? `<button data-do="skipyes">${skipText(s, event)}</button><button data-do="skipno">Keep it</button>`
    : '<button data-do="skip" class="back">Skip this event</button>';
  if (event.dns) return `<div class="event-name">Nothing left this season</div><div class="sub">You didn't turn up for the ${escapeHtml(name)}, and nothing comes after it.</div><div class="menu-buttons stay"><button data-do="skipyes" class="primary">On to the next season</button></div>`;
  return `${owed ? `<div class="card-part fitted"><div class="part-name">A prize to pick</div><div class="sub">For winning the ${escapeHtml(cupDef(owed).name)}: ${escapeHtml(cupDef(owed).first.text)}.</div><button data-do="page" data-id="prize">Pick it</button></div>` : ''}${s.at === 0 && !s.run && s.last ? lastSeason(s.last) : ''}${calloutCards(s)}
    <div class="sub">${whenText(s, event)}${s.run ? '' : `, ${awayText(s, event)}`}. ${special ? 'Outside the league' : escapeHtml(LEAGUES[leagueOf(s)].name)}</div>
    <div class="event-name">${escapeHtml(name)}</div>${event.duel ? `<div class="sub">You have put up <b>${credits(event.stake)}</b>. The winner takes <b>${credits(2 * event.stake)}</b>.</div>` : open ? `<div class="sub">For money, not points. A win pays <b>${credits(eventPay(s).win)}</b>.</div>` : ''}${feeNote(s)}${signNote(s, event)}${round ? roadCard(s) : ''}${tracks.length > 1 ? list : ''}
    <button class="small" data-do="page" data-id="event">${open ? 'The track and your rivals' : 'Rivals, points and prizes'}</button>
    ${isSeries(nextEvent(s)) && !round ? packCard(s) : ''}
    ${entryCard(entry, wrecked)}
    ${podRow(pod, ready, 'season')}
    <div class="menu-buttons stay">${goButtons('seasongo', go, pod, podTrouble(entry, wrecked))}${skip}</div>`;
}

/** A showdown that waits for your answer, and the invitations you haven't signed up for. */
function calloutCards(s) {
  if (s.run) return '';
  return [openDuel(s), ...openInvites(s)].filter((e) => e && e !== nextEvent(s)).map((e) => `<div class="card-part fitted"><div class="part-name">${e.duel ? 'A showdown' : 'An invitation'}</div><div class="sub">${escapeHtml(calloutText(s, e))}.</div><button data-do="callout" data-id="${s.calendar.indexOf(e)}">${e.duel ? 'Answer' : 'See it'}</button></div>`).join('');
}

/** What letting the next event go by comes to, on the button that does it. */
function skipText(s, event) {
  if (isLate(s, event)) { const cost = dnsCost(career, event); return `Yes, a DNS: ${isOpen(event) ? 'you are out of it' : 'no points'}${cost ? `, and ${credits(cost)} lost` : ''}`; }
  return event.special ? 'Yes, enter it another time' : event.in && nextAt(s) > s.at ? 'Yes, pull out: it costs nothing' : `Yes, skip it: ${isOpen(event) ? 'nothing lost' : 'no points'}`;
}

/** Whether you signed up for the next event, and what scores that you would miss on the way to it. */
function signNote(s, event) {
  if (s.run) return '';
  const before = s.calendar.slice(s.at, nextAt(s)).filter((e) => !e.dns && !e.duel && lastDay(e) < event.day), missed = before.filter((e) => !isOpen(e)), races = before.length - missed.length;
  return [
    event.in ? '' : '<div class="sub">You haven\'t signed up for anything, so this is the first thing on. The calendar has the rest.</div>',
    missed.length ? `<div class="notice">Before it, and you aren't signed up: ${escapeHtml(missed.map((e) => `${shortName(e)} (${whenText(s, e)}, ${eventInfo(e).points[0]} points)`).join(', '))}. Race this one and they go by without you.</div>` : '',
    races ? `<div class="sub">${races} ${races === 1 ? 'race' : 'races'} for money before it that you aren't signed up for: see the calendar.</div>` : '',
  ].join('');
}

/** Between a championship's races: how it is going, and the money. */
function roadCard(s) {
  const { t, purse, spared } = s.run, rows = table(t), at = rows.findIndex((e) => e.key === YOU), packed = packedItems(career);
  return `<div class="card-part fitted"><div class="part-name">${ordinal(at + 1)} after ${t.round} of ${t.tracks.length}, ${rows[at].points} points</div>
    <div>Winnings so far: <b>${credits(purse)}</b>, paid at the end.</div>
    <div>Crew's tab: <b>${credits(career.tab)}</b> of ${credits(tabLimit(career))}. It pays for repairs once your own money has run out, and comes off your winnings.</div>
    ${packed.length ? `<div class="against">Packed:</div>${packed.map((it) => `<button data-do="slot" data-id="${it.slot}">${escapeHtml(itemTitle(it))}</button>`).join('')}` : ''}
    ${sparePod(career) ? `<div class="against">Spare frame: ${escapeHtml(sparePod(career).name)}, for when this one is destroyed.</div>` : spared ? '<div class="against">You are in your spare frame. The other one waits until you are home.</div>' : ''}</div>`;
}

/** Before a championship: what you are taking, and the way to change it. */
function packCard(s) {
  const packed = packedItems(career), pod = career.parked.find((p) => p.id === s.pack.spare), going = [...packed.map(itemTitle), ...(pod ? [`${pod.name} as your spare frame`] : [])];
  return `<div class="card-part"><div class="part-name">On the road</div><div class="sub">Between its races you can repair, but there are no shops. The prize money comes at the end.</div>
    <div>${going.length ? `Packed: ${escapeHtml(going.join(', '))}.` : 'Nothing packed yet.'}</div><button data-do="page" data-id="pack">Pack for it</button></div>`;
}

/** What to take to the championship that is next: a few spare parts, and from the Territory Series up a spare pod. */
function packPage() {
  const s = career.season, packed = packedItems(career), spares = spareItems(career), full = packed.length >= PACK_MAX;
  const parts = spares.map((it) => { const on = packed.includes(it); return `<div class="card-part${on ? ' picked' : ''}" data-preview="item:${it.id}">${partHead(it)}<div class="against">${escapeHtml(slotName(it.slot))}, on your frame:</div>${changeLines(changeFrom(career, it))}
    <button data-do="pack" data-id="${it.id}"${!on && full ? ' disabled' : ''}>${on ? 'Leave it at home' : 'Pack it'}</button></div>`; }).join('');
  const allowed = leagueOf(s) >= SPARE_FROM;
  const pods = career.parked.map((p) => { const why = spareTrouble(career, p.id), on = !why && s.pack.spare === p.id, view = viewOf(career, p.id); return `<div class="card-part${on ? ' picked' : ''}"${why ? '' : ` data-preview="pod:yours:${p.id}"`}>
    <div class="part-name">${escapeHtml(p.name)}</div><div class="sub">Rates ${podRating(garageSpec(view))} as it stands.</div>${why ? `<div class="cost">${escapeHtml(why)}</div>` : ''}
    <button data-do="packpod" data-id="${on ? '' : p.id}"${why ? ' disabled' : ''}>${on ? 'Leave it at home' : 'Bring it as the spare'}</button></div>`; }).join('');
  return `<div class="event-name">Pack for the ${escapeHtml(eventInfo(nextEvent(s)).name)}</div>
    <h2>Spare parts: ${packed.length} of ${PACK_MAX}</h2>${parts || '<div class="sub">There is nothing on your rack. The junk yard sells parts, and so do the makers on the computer.</div>'}
    <h2>Spare frame</h2>${!allowed ? `<div class="sub">From the ${escapeHtml(LEAGUES[SPARE_FROM].name)} up you can bring a second frame of your own.</div>`
    : `<div class="sub">If yours is destroyed, this one can race the rest of the championship. It has to meet the same entry rules.</div>${pods || '<div class="sub">You have no other frame. The frames page sells them.</div>'}`}
    <button class="small" data-do="page" data-id="next">Back to the race</button>`;
}

/** What the next event costs to enter, until you have paid it. */
function feeNote(s) {
  const fee = entryFee(s);
  if (!fee || s.run) return '';
  const payer = feePayer(career);
  if (payer) return `<div class="sub">Entry fee: <b>paid by ${escapeHtml(payer)}</b>.</div>`;
  return `<div class="sub">Entry fee: <b>${credits(fee)}</b>.${fee > career.credits ? ' What you can\'t pay now comes out of your winnings.' : ''}</div>`;
}

/** More on the next event: what it is about, what it is worth and who you race. */
function eventPage() {
  const s = career.season, { name, blurb, cup, special, points, prize, title, tracks } = eventInfo(nextEvent(s)), { win } = eventPay(s), { says } = LEAGUES[leagueOf(s)];
  const grid = special ? rivals(s) : rivals(s).map((r) => ({ ...r, rank: standingOf(s, r.id).rank })).sort((a, b) => a.rank - b.rank);
  return `<div class="event-name">${escapeHtml(name)}</div><div class="sub">${escapeHtml(blurb)}</div>
    ${tracks.map((id) => `<div class="track-row"><b>${escapeHtml(trackDef(id).name)}</b> <span class="tags">${escapeHtml(trackTags(trackDef(id)))}</span></div>`).join('')}
    <h2>What it is worth, 1st to 6th</h2><div class="sub">${points.length ? `Ranking points: ${points.join(', ')}.` : 'No ranking points.'} Winning ${tracks.length > 1 ? 'a' : 'the'} race pays ${credits(win)}.${prize ? ` The top three at the end get ${prize.join(', ')} cr on top.` : ''}</div>
    ${cup ? `<div class="sub">The winner is the <b>${escapeHtml(title)}</b>, now ${escapeHtml(racerName(s.holders[cup.id]))}.${career.prizes.given.includes(cup.id) ? '' : ` Your first win also brings <b>${escapeHtml(cup.first.text)}</b>.`}</div>` : ''}
    <h2>On your grid, with their frame ratings</h2><table class="league">${grid.map((r) => `<tr><td>${special ? r.number : ordinal(r.rank)}</td><td>${special ? `${escapeHtml(r.name)}<div class="worn-title">${escapeHtml(r.job)}, ${escapeHtml(r.pod)}</div>` : nameCell(r.id)}</td><td>${podRating(r.spec)}</td></tr>`).join('')}</table>
    ${special ? '' : `<div class="sub">${escapeHtml(says)}</div>`}
    <button class="small" data-do="page" data-id="next">Back to the race</button>`;
}

/** The events that road machines open (specials.js): what each lets in, what it pays, and the way in. */
function specialPage() {
  const s = career.season;
  const [yours, shut] = [true, false].map((open) => SPECIALS.filter((e) => hasModel(career, e.opens) === open));
  const cards = yours.map(({ id, name, blurb, rule, limit, tracks, fee, win, prize }) => {
    const state = specialState(s, id), why = specialTrouble(career, id);
    const checks = state === 'open' ? entryChecks(garageSpec(career), specialEntry(id)) : [], can = checks.length && checks.every(({ ok }) => ok);
    return `<div class="card-part${state === 'in' ? ' fitted' : ''}"><div class="part-name">${escapeHtml(name)}</div><div class="sub">${escapeHtml(blurb)}</div>
      <div><b>${escapeHtml(rule.text)}</b>${limit ? ` Rating ${limit} or less.` : ''}</div>
      <div class="sub">${escapeHtml(tracks.map((t) => trackDef(t).name).join(', '))}</div>
      <div>A win pays ${credits(win)}, and the top three at the end get ${prize.join(', ')} cr. ${fee ? `Entry ${credits(fee)}.` : 'No entry fee.'}</div>
      ${checks.length ? `<div class="${can ? 'gain' : 'cost'}">${can ? 'The frame on your stands can enter.' : `The frame on your stands can't enter yet. ${escapeHtml(checks.filter(({ ok }) => !ok).map(({ text }) => text).join(' '))}`}</div>` : ''}
      ${why ? `<div class="even">${escapeHtml(why)}</div>` : `<button data-do="joinspecial" data-id="${id}">Sign up</button>`}</div>`;
  }).join('');
  const others = shut.map((e) => `<tr><td>${escapeHtml(e.name)}</td><td>For ${escapeHtml(keyTo(e))}</td><td>${credits(e.prize[0])}</td></tr>`).join('');
  return `<div class="sub">Outside the league: these pay, but score no ranking points and cost you none. A road machine of yours opens them, and each is held once a season. Sign up, and it goes on the next weekend that is free.</div>
    ${roadMachines(career).length ? '' : `<div class="notice">You have no road machine yet. The makers sell them, on the computer.</div><button class="small" data-do="podsale">See the showrooms</button>`}${cards}
    ${others ? `<h2>For other machines</h2><table class="league specials"><tr><th>Event</th><th>What it takes</th><th>First prize</th></tr>${others}</table>` : ''}`;
}

/** Where you would go if the season ended now, and by how many points. */
function outlookCard(s) {
  const { place, points, move, clear, behind, begun } = outlook(s), league = leagueOf(s), top = league === LEAGUES.length - 1, by = (n) => `${n} point${n === 1 ? '' : 's'}`;
  const [cls, says] = !begun ? ['even', `Nobody has points yet. ${top ? 'First is champion of the world' : `The top ${MOVERS} go up`}${league ? `, the bottom ${MOVERS} go down` : ''}.`]
    : move > 0 ? ['gain', `Going up as it stands, ${by(clear)} clear of ${ordinal(MOVERS + 1)}.`]
      : move < 0 ? ['cost', `Going down as it stands, ${by(behind)} short of safety.`]
        : behind === null ? ['gain', `Champion as it stands, ${by(clear)} clear.`]
          : ['even', `${by(behind)} behind ${top ? 'the lead' : `${ordinal(MOVERS)} and going up`}${clear === null ? '' : `, ${by(clear)} clear of going down`}.`];
  return `<div class="card-part fitted"><div class="part-name">${ordinal(place)} of ${LEAGUE_SIZE}, ${by(points)}</div><div class="${cls}">${says}</div></div>`;
}

/** How many of the events to come the board in the room has room for. */
const ON_BOARD = 14;
/** What is coming up, on the calendar's board in the room. */
function showCalendarSign() {
  const s = career.season, next = nextEvent(s), short = (e) => `${dateOf(e.day)} ${MONTHS[monthOf(e.day)].name.slice(0, 3)}`;
  room.showBoard({ title: `TODAY: ${todayText(s).toUpperCase()}`, rows: s.calendar.slice(s.at, s.at + ON_BOARD).map((e) => ({ text: `${short(e)}  ${shortName(e)}`, how: resultText(s, e) || (e.in ? 'Signed up' : ''), state: e === next ? 'now' : e.dns ? 'done' : '', scores: !isOpen(e) })) });
}

/** Your league: where you stand, and the table. */
function leaguePage() {
  const s = career.season, { league, place, rank } = standingOf(s);
  return `<div class="part-name">${escapeHtml(LEAGUES[league].name)}</div>
    <div class="sub">${ordinal(place)} of ${LEAGUE_SIZE} in the league, <b>ranked ${ordinal(rank)} of ${ranking(s).length}</b>. Championships and trials score ranking points. Open races don't.</div>
    <div class="sub">Its seasons: ${escapeHtml(LEAGUES[league].season.says)}</div>
    ${outlookCard(s)}<h2>League table</h2>${leagueRows(league)}`;
}

/** The parts you can have as the prize you are owed, and what each would do for your pod. */
function prizePage() {
  const cup = cupDef(career.prizes.owed[0]);
  return `<div class="part-name">${escapeHtml(cup.name)} prize</div><div class="sub">Pick one. It is new, and goes on the rack.</div>
    ${prizeChoices(cup.id).map(({ slot, part }) => { const item = { slot, part, cond: 1 };
    return `<div class="card-part" data-preview="prize:${slot}:${part}">${partHead(item)}<div class="against">${escapeHtml(slotName(slot))}, on your frame:</div>${changeLines(changeFrom(career, item))}
      <button data-do="prize" data-id="${slot}:${part}">Take this one</button></div>`; }).join('')}`;
}

function lastSeason({ n, league, place, to, bonus }) {
  const moved = to > league ? `Up to the ${LEAGUES[to].name}, with its tracks open to you for good.`
    : to < league ? `Down to the ${LEAGUES[to].name}. Your tracks stay open.` : `Another season in the ${LEAGUES[to].name}.`;
  return `<div class="card-part fitted"><div class="part-name">Season ${n}: ${ordinal(place)} in the ${escapeHtml(LEAGUES[league].name)}</div>
    <div class="${to > league ? 'gain' : to < league ? 'cost' : 'even'}">${escapeHtml(moved)}</div>${bonus ? `<div class="gain">League champion: +${credits(bonus)}</div>` : ''}</div>`;
}

/**
 * To enter: a plain yes or no for your pod, then each rule with a tick or a cross and what your pod has.
 * entry: eventEntry (season.js). wrecked: your pod was destroyed earlier in this championship.
 */
function entryCard(entry, wrecked = false) {
  const missing = missingSlots(career), can = !podTrouble(entry, wrecked);
  const checks = entryChecks(garageSpec(career), entry).map(({ ok, rule, yours }) => [ok, rule, yours]);
  if (!checks.length) checks.push([true, 'Any frame', 'no rating limit']);
  if (missing.length) checks.push([false, 'A part in every slot', `yours has no ${missing.map((slot) => slotName(slot).toLowerCase()).join(', ')}`]);
  else if (wrecked && fixCost(career)) checks.push([false, 'Fully fixed', 'yours was destroyed in this championship']);
  return `<div class="entry ${can ? 'yes' : 'no'}"><div class="verdict">${can ? 'Your frame can enter' : 'Your frame can\'t enter yet'}</div>${checks.map(([ok, rule, yours]) =>
    `<div class="check ${ok ? 'gain' : 'cost'}"><b>${ok ? '&#10003;' : '&#10007;'}</b><span>${escapeHtml(rule)}<i>${escapeHtml(yours)}</i></span></div>`).join('')}</div>`;
}

/**
 * What gets your own pod into a race it can't enter: { fixes: [[action, id, label], ...] }, or null if it can. The same reasons as cupPod (career.js).
 */
function podTrouble(entry, wrecked = false) {
  const missing = missingSlots(career), spare = spareReady(career) ? [['usespare', '', `Race your spare from here on: ${sparePod(career).name}`]] : [];
  if (missing.length) return { fixes: [...missing.map((slot) => ['slot', slot, `Fill the empty slot: ${slotName(slot)}`]), ...spare] };
  const faults = entryFaults(garageSpec(career), entry);
  if (faults.length) return { fixes: [...faults.flatMap(fixesFor), ...spare] };
  if (wrecked && fixCost(career)) return { fixes: [...(budget(career) ? [['fix', '', fixLabel(fixCost(career))]] : []), ...spare] };
  return null;
}

/** The buttons for one rule your pod breaks (entryFaults): the part to take off or fit, or where to change it.
 * @param {{ slots: string[], part?: string, road?: string }} fault */
function fixesFor({ slots, part, road: short }) {
  const road = onRoad(career.season);
  if (short) return road ? [] : short === 'restore' && restorePrice(career, career.pod.id) !== null ? [['putback', '', `Put it back as it was sold · ${credits(restorePrice(career, career.pod.id))}`]]
    : short === 'model' ? [['open', 'pods', 'Race another of your frames']] : [['roadwork', '', 'See what the stewards want']];
  // A legendary or a works pod can't be changed to suit: the way in is another pod.
  if (career.pod.works || slots.some((slot) => isBodySlot(career.pod.body, slot)) || (!slots.length && career.parked.length)) return road ? [] : [['open', 'pods', 'Race another of your frames']];
  if (!slots.length) return [['close', '', 'Change parts on your frame']];
  if (!part) return slots.map((slot) => ['slot', slot, `Change: ${slotName(slot)}`]);
  const [slot] = slots;
  if (part === 'none') return [['meet', `${slot}:none`, `Take the ${slotName(slot).toLowerCase()} off`]];
  const spare = sparesHere(career, slot).filter((it) => it.part === part).sort((a, b) => b.cond - a.cond)[0];
  return spare ? [['meet', `${slot}:${spare.id}`, `Fit your ${PARTS[slot][part].name}`]] : road ? [] : [['shopfor', slot, `Shop for a ${PARTS[slot][part].name}`]];
}

/** The way onto the grid. If your own pod can't go, putting that right comes first, and racing the loaner is said out loud. */
function goButtons(action, label, pod, trouble) {
  const loaner = pod === 'loaner' ? `${label}: loaner, half prize` : label;
  if (!trouble) return `<button data-do="${action}" class="primary">${loaner}</button>`;
  return `${trouble.fixes.map(([act, id, text], i) =>
    `<button data-do="${act}" data-id="${id}"${i ? '' : ' class="primary"'}>${escapeHtml(text)}</button>`).join('')}<button data-do="${action}" class="back">${loaner}</button>`;
}

/** A league's table, with who goes up and who goes down. */
function leagueRows(league) {
  const table = leagueTable(career.season, league), top = league === LEAGUES.length - 1;
  return `<table class="league">${table.map(({ id, points }, i) => {
    const up = i < MOVERS && !top, down = i >= table.length - MOVERS && league > 0;
    return `<tr class="${[id === YOU && 'me', up && 'up', down && 'down', i === MOVERS && !top && 'cut', i === table.length - MOVERS && league > 0 && 'cut'].filter(Boolean).join(' ')}">
      <td>${i + 1}</td><td>${nameCell(id)}</td><td>${points}</td></tr>`;
  }).join('')}</table><div class="sub">${top ? '' : `The top ${MOVERS} go up to the ${escapeHtml(LEAGUES[league + 1].name)}. `}${league ? `The bottom ${MOVERS} go down to the ${escapeHtml(LEAGUES[league - 1].name)}.` : 'Nobody goes down from here.'}</div>`;
}

function rankingPage() {
  let league = null;
  const worth = LEAGUES.flatMap((l) => l.cups.map((id) => cupPoints(id)[0]));
  const rows = ranking(career.season).map((r, i) => {
    const head = r.league !== league ? `<tr class="head"><td colspan="3">${escapeHtml(LEAGUES[league = r.league].name)}</td></tr>` : '';
    return `${head}<tr class="${r.id === YOU ? 'me' : ''}"><td>${i + 1}</td><td>${nameCell(r.id)}</td><td>${r.points}</td></tr>`;
  }).join('');
  return `<div class="sub">Every pilot there is, league on league. Points start again each season: a championship is worth ${Math.min(...worth)} to ${Math.max(...worth)} for the win, a trial ${EVENT_POINTS[0]}, an open race nothing.</div>
    <table class="league">${rows}</table>`;
}

function titlesPage() {
  const s = career.season, won = wonTitles(s), names = [...new Map(won.map((w) => [w.title, w.name]))];
  return `<h2>Yours</h2>${won.length ? `${won.map((w) => `<div class="track-row">${escapeHtml(w.name)}, season ${w.season}</div>`).join('')}
      <div class="sub">Go by:</div><div class="menu-buttons track-list">${[...names, ['', 'No title']].map(([key, name]) =>
    `<button data-do="wear" data-id="${key}"${key === (s.worn ?? '') ? ' class="on"' : ''}>${escapeHtml(name)}</button>`).join('')}</div>` : '<div class="sub">None yet. Win a championship or a league and its title is yours to wear.</div>'}
    <h2>Who holds what</h2>${LEAGUES.map((l, i) => `<div class="sub">${escapeHtml(l.name)}</div><table class="league titles">${TITLES.filter((t) => t.league === i).map((t) =>
    `<tr class="${s.holders[t.key] === YOU ? 'me' : ''}"><td>${escapeHtml(t.name)}${isContested(s, t.key) ? '' : '<div class="worn-title">Not raced for this season</div>'}</td><td>${escapeHtml(racerName(s.holders[t.key]))}</td></tr>`).join('')}</table>`).reverse().join('')}`;
}

/** The season on the wall: the top of your league and you. */
function showSeasonSign() {
  const s = career.season, { league, place, rank } = standingOf(s), table = leagueTable(s, league);
  const rows = table.map((r, i) => ({ place: i + 1, who: racerName(r.id), points: r.points, me: r.id === YOU })).filter((r, i) => i < (place <= 5 ? 5 : 4) || r.me);
  room.showSeason({ name: LEAGUES[league].name.toUpperCase(), rows, foot: `SEASON ${s.n}   ${todayText(s).toUpperCase()}   RANKED ${ordinal(rank).toUpperCase()}` });
}

/* ---------- Home and the workbench ---------- */

/** Your pod or the loaner, with your pod's state and the repairs it needs. kind: 'season' or 'test'. */
function podRow(pod, ready, kind) {
  const cost = fixCost(career);
  return row('pod', [['garage', 'Your frame', !ready], ['loaner', 'Loaner']], pod)
    + `<div class="sub">${escapeHtml(pod === 'loaner' ? `The scrap dealer's frame, rating ${podRating(LOANER_SPEC)}. Its damage is free${kind === 'test' || (kind === 'season' && nextEvent(career.season).duel) ? '' : ', but he keeps half the prize'}.${kind === 'season' && !isOpen(nextEvent(career.season)) ? ' Ranking points count in full.' : ''}` : podSummary(career))}</div>`
    + (cost ? `<button class="small" data-do="fix"${budget(career) ? '' : ' disabled'}>${fixLabel(cost)}</button>` : '');
}
const fixLabel = (cost) => (budget(career) >= cost ? `Fix everything · ${credits(cost)}${fixedRating()}` : `Fix what you can · ${credits(cost)} for all`);

/** What the pod would rate with every fitted part repaired, for the repair button: ", rating 455 to 500". Empty slots aside. */
function fixedRating() {
  const spec = garageSpec(career), was = podRating(spec), is = podRating({ ...spec, cond: {} });
  return missingSlots(career).length || was === is ? '' : ` · rating ${was} to ${is}`;
}

/** One line on the garage pod: its condition on the grid, or what is missing. */
export function podSummary(c) {
  const missing = missingSlots(c);
  if (missing.length) return `Your frame can't race: no ${missing.map((slot) => slotName(slot).toLowerCase()).join(', ')}.`;
  const { engine, cockpit } = startCondition(garageSpec(c));
  return `Your frame: rating ${podRating(garageSpec(c))}, engines ${percent(engine)}, cockpit ${percent(cockpit)}.`;
}

/** Your home track, or another one to visit: test on it, or move there. */
function homePanel() {
  const price = (id) => (id === career.home ? 'Home' : visitCost(career, id) ? `${credits(visitCost(career, id))} a visit` : 'Free');
  if (state.choosing) {
    return ['Test tracks', `<div class="sub">You alone against the clock, with no prize and no damage to pay for. Your home track and ${escapeHtml(trackDef(FREE_TRACK).name)} are free. Anywhere else charges for the visit.</div>
      <div class="menu-buttons track-list">${TRACKS.map((t) =>
        `<button data-do="visit" data-id="${t.id}"${t.id === career.home ? ' class="on"' : ''}>${escapeHtml(t.name)}<span class="tags">${escapeHtml(trackTags(t))} &#183; ${price(t.id)}</span></button>`).join('')}</div>
      <button class="small" data-do="visit" data-id="${career.home}">Back</button>`];
  }
  const t = trackDef(state.track ?? career.home), isHome = t.id === career.home, visit = visitCost(career, t.id), rent = homeCost(t.id);
  const times = career.times[t.id], ready = canRace(career);
  return [isHome ? 'Home track' : 'Visit a track', `<div class="part-name">${escapeHtml(t.name)}</div><div class="sub"><span class="tags">${escapeHtml(trackTags(t))}</span></div><div class="sub">${escapeHtml(t.blurb)}</div>
    <div class="sub">${isHome ? `Test runs are free. ${rent ? `Being based here costs <b>${credits(rent)}</b> after each career race${billsPaid(career, 0, rent).home ? `, and ${escapeHtml(BRANDS[career.deal.maker].name)} pays it` : ''}.` : 'So is being based here.'}` : visit ? `A visit costs <b>${credits(visit)}</b>, for as many test runs as you like until you leave.` : 'Test runs here are free.'}</div>
    <table class="times"><tr><td>Your best ${isSprint(t) ? 'run' : 'lap'}</td><td>${times ? formatTime(times.best) : 'Not set yet'}</td></tr>
    <tr><td>Latest test</td><td>${times ? `${formatTime(times.last)}${times.last > times.best ? ` (+${(times.last - times.best).toFixed(2)} s)` : ' (your best)'}` : '--'}</td></tr></table>
    <h2>Frame</h2>${podRow(ready ? pick.pod : 'loaner', ready, 'test')}
    <div class="menu-buttons"><button data-do="test" data-id="${t.id}" class="primary"${visit > career.credits ? ' disabled' : ''}>${visit ? `Test run, ${credits(visit)}` : 'Test run'}</button>
    ${isHome ? '' : `<button data-do="sethome" data-id="${t.id}">Move here, ${rent ? `${credits(rent)} a race` : 'free'}</button>`}<button data-do="tracks" class="back">Go to another track</button></div>`];
}

/** Who works on your pod: the crew you have, and the others to hire. */
function crewPanel() {
  const mine = crewDef(career.crew);
  return ['Pit crew', `<div class="sub">The crew mends some of each race's wear and damage for nothing, and works on your frame in the pit lane. You pay them after each career race. Change them whenever you like.${billsPaid(career, 1, 0).crew ? ` ${escapeHtml(BRANDS[career.deal.maker].name)} pays up to ${credits(billsPaid(career, 1e6, 0).crew)} of it.` : ''}</div>
    ${CREWS.map((crew) => `<div class="card-part${crew === mine ? ' fitted' : ''}"><div class="part-name">${escapeHtml(crew.name)}</div><div class="sub">${escapeHtml(crew.says)}</div>
      <div>${crew.wage ? `${credits(crew.wage)} a race` : 'Free'}. ${crew.mends ? `Mends ${percent(crew.mends)} of the damage.` : 'Mends nothing.'} ${crew.pace > 1 ? `Pit stops ${percent(1 - 1 / crew.pace)} shorter.` : ''}</div>
      ${crew === mine ? '<div class="gain">Working for you</div>' : `<button data-do="hire" data-id="${crew.id}">${crew.wage > mine.wage ? 'Hire them' : 'Go back to them'}</button>`}</div>`).join('')}`];
}

function showHomeMap() {
  const t = trackDef(career.home), times = career.times[t.id];
  room.showMap({ name: t.name.toUpperCase(), points: t.controlPoints, open: !!t.open, lines: [times ? `BEST ${formatTime(times.best)}` : 'NO TIME YET'] });
}

/** Trims, the thermostat and the paint: all free. */
function benchPanel() {
  const spec = garageSpec(career);
  let group = '', html = career.pod.body ? '' : '<div class="sub">Trims and paint are free. Trims show on the stats as you move them.</div>';
  for (const [g, path, label, type, opts] of SPEC_SCHEMA) {
    if (career.pod.body && g !== 'Cooler') continue;
    if (g !== group) { group = g; html += `<h2>${g}</h2>`; }
    const [part, field] = path.split('.'), value = spec[part][field], id = `bench-${path.replace('.', '-')}`;
    const input = type === 'select' ? `<select id="${id}" data-look="${path}">${opts.map((o) => `<option${o === value ? ' selected' : ''}>${o}</option>`).join('')}</select>`
      : `<input id="${id}" data-look="${path}" type="${type}" value="${value}"${type === 'color' ? '' : ` min="${opts[0]}" max="${opts[1]}" step="${opts[2] ?? 1}"`}>`;
    html += `<div class="bench-row"><label for="${id}">${label}</label>${input}<span class="val">${benchValue(path, value)}</span></div>`;
    const trim = TRIMS.find(([k]) => `trim.${k}` === path);
    if (trim) html += `<div class="sub">${escapeHtml(trim[2][0].toUpperCase() + trim[2].slice(1))}</div>`;
  }
  if (career.pod.body) return ['Workbench', `<div class="sub">${escapeHtml(career.pod.name)} keeps its own paint and trims. Only its cooler can be set.</div>${html}`];
  return ['Workbench', html];
}
const benchValue = (path, v) => (typeof v !== 'number' || path === 'livery.number' ? '' : path.startsWith('trim.') ? `${v > 0 ? '+' : ''}${percent(v)}` : percent(v));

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
  const val = e.target.parentElement.querySelector('.val');
  if (val) val.textContent = benchValue(path, v);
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
  tournext: () => { if (!nextStop(career)) focusFirst(); },
  tourskip: () => { endTour(); openPanel(null); feet(); },
  list: () => openPanel('list'),
  numbers: () => { toggleNumbers(); renderPanel(); preview(null); },
  open: (id) => openPanel(id),
  slot: (id) => openPanel('slot', id),
  fit: (id) => {
    const slot = state.slot, item = career.items.find((it) => it.id === id) ?? 'none';
    fitNow(slot, id, changeFrom(career, item, slot), item === 'none' ? 'Taken off' : `Fitted ${itemTitle(item)}`);
  },
  repair: (id) => changed(repairPart(career, id), true),
  replace: (id) => changed(replacePart(career, id), true),
  fix: () => changed(fixPod(career), true),
  pack: (id) => changed(packPart(career, id)),
  packpod: (id) => changed(packPod(career, id || null)),
  usespare: () => changed(switchToSpare(career), true),
  shopfor: (id) => openPanel('mail', id),
  meet: (id) => {
    const [slot, part] = id.split(':'), item = career.items.find((it) => it.id === part) ?? 'none';
    fitNow(slot, part, changeFrom(career, item, slot), item === 'none' ? 'Taken off' : `Fitted ${PARTS[slot][item.part].name}`);
  },
  pod: (id) => { pick.pod = id; savePick(); renderPanel(); preview(null); },
  table: (id) => actions.page(id),
  callout: (id) => { actions.page('calendar'); openCalendar(career, career.season.calendar[Number(id)]); renderPanel(); },
  page: (id) => { state.page = id; if (id === 'calendar') openCalendar(career); state.skipping = false; renderPanel(); $('hangar-panel').scrollTop = 0; },
  prize: (id) => { state.page = 'next'; changed(choosePrize(career, career.prizes.owed[0], ...id.split(':')), true); $('hangar-panel').scrollTop = 0; },
  wear: (id) => { wearTitle(career.season, id || null); changed({ ok: true, text: id ? `You go by ${TITLES.find((t) => t.key === id).name}` : 'No title worn' }); },
  seasongo: () => handlers.seasonRace(pick.pod),
  joinspecial: (id) => { const result = joinSpecial(career, id); if (result.ok) { state.page = 'calendar'; openCalendar(career, result.event); } changed(result, true); $('hangar-panel').scrollTop = 0; },
  roadwork: () => openPanel('pods', 'road'),
  podsale: () => openPanel('mail'),
  putback: () => changed(restore(career, career.pod.id), true),
  skip: () => { state.skipping = true; renderPanel(); $('hangar-panel').querySelector('[data-do="skipno"]').focus(); },
  skipno: () => { state.skipping = false; renderPanel(); $('hangar-panel').querySelector('[data-do="skip"]').focus(); },
  skipyes: () => {
    state.skipping = false;
    const event = nextEvent(career.season), { name } = eventInfo(event), dns = isLate(career.season, event), done = skipLeagueEvent(career);
    if (!done) { changed({ ok: true, text: dns ? `${name}: DNS` : `You are out of the ${name}` }); $('hangar-panel').scrollTop = 0; return; }
    const { season, deal, open } = done;
    changed({ ok: true, text: [season ? `Season ${season.n} is over: ${ordinal(season.place)} in the ${LEAGUES[season.league].name}` : dns ? `${name}: DNS` : open ? 'Skipped' : 'Skipped: the league raced without you', ...deal].join('. ').replaceAll('..', '.') });
    $('hangar-panel').scrollTop = 0;
    if (season) handlers.seasonOver(season);
  },
  sethome: (id) => { setHome(career, id); state.track = null; changed({ ok: true, text: `${trackDef(id).name} is home` }); focusFirst(); },
  tracks: () => { state.choosing = true; renderPanel(); focusFirst(); },
  visit: (id) => { Object.assign(state, { choosing: false, track: id }); renderPanel(); $('hangar-panel').scrollTop = 0; focusFirst(); },
  test: (id) => handlers.testRun(id, canRace(career) ? pick.pod : 'loaner'),
  openup: (id) => openPanel('build', null, id),
  hire: (id) => { hireCrew(career, id); changed({ ok: true, text: `${crewDef(id).name}: hired` }); },
};
// The shops', the sponsors board's and the pods page's own buttons: buying, selling and signing change the career, the rest only the page.
for (const [name, act] of Object.entries({ ...shopActions, ...sponsorActions, ...podActions })) {
  actions[name] = (id) => {
    const at = $('hangar-panel').scrollTop, result = act(career, id);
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
// The calendar's: signing up and pulling out change the career.
for (const [name, act] of Object.entries(calendarActions)) {
  actions[name] = (id, mouse) => {
    const result = act(career, id, mouse);
    if (result?.do) actions[result.do](result.id);
    else if (result?.go) {
      if (result.text) toast(result.text);
      saveCareer(career);
      // The loaner is worth a second look: it takes half the prize.
      if (result.go === 'race' && pick.pod === 'garage') actions.seasongo(); else { refresh(); actions.page('next'); focusFirst(); }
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

/** Fits a part and says what it did for the pod. */
function fitNow(slot, id, change, text) {
  const ok = fitPart(career, slot, id);
  const best = [...change.better.slice(0, 2), ...change.worse.slice(0, 1)].map((r) => r.text).join(', ');
  state.item = null;
  changed({ ok, text: ok ? `${text}${best ? `: ${best}` : ''}` : 'That part doesn\'t go there' }, true);
}

function onClick(e) {
  const button = e.target.closest('[data-do]');
  if (!button || button.disabled) return;
  if (button.dataset.do === 'pick') { pressRow($('hangar-panel'), button, e.detail > 0); return; }
  const { ...what } = button.dataset, was = button.getBoundingClientRect(), inPanel = $('hangar-panel').contains(button);
  actions[what.do]?.(what.id, e.detail > 0);
  if (inPanel) keepPlace(what, was);
}

/* ---------- Tags and the bar along the bottom ---------- */

function renderTags() {
  const at = $('hangar-tags').contains(focused()) ? focused().dataset.tag : null;
  $('hangar-tags').innerHTML = SLOTS.map(([slot, label]) => {
    const item = fittedItem(career, slot), none = career.fitted[slot] === 'none';
    const cond = item ? `<b class="${condClass(item.cond)}">${percent(item.cond)}</b>` : none ? '<b>none</b>' : '<b class="bad">empty</b>';
    return `<button class="tag" data-tag="${slot}" data-do="slot" data-id="${slot}">${escapeHtml(label.replace(' and reheat', '').replace('Fuel t', 'T'))} ${cond}</button>`;
  }).join('') + Object.entries(PLACES).filter(([kind]) => isThere(kind)).map(([kind, [label, key]]) => `<button class="tag place" data-tag="${kind}" data-do="open" data-id="${kind}">${label} <b class="key-only">${key}</b></button>`).join('');
  if (at) $('hangar-tags').querySelector(`[data-tag="${at}"]`)?.focus();
}

/** The next season event, and whether your pod is let in. */
function nextNote() {
  const s = career.season, event = nextEvent(s), { name } = eventInfo(event), faults = missingSlots(career).length ? [] : entryFaults(garageSpec(career), eventEntry(s));
  const duel = openDuel(s);
  return `${duel ? `${escapeHtml(calloutText(s, duel))}: your answer is on the calendar. ` : ''}${event.in ? 'Signed up for' : 'Next on'}: ${escapeHtml(name)}, ${whenText(s, event)}.${faults.length ? ` <span class="cost">Your frame can't enter: ${escapeHtml(faults.map((f) => f.text[0].toLowerCase() + f.text.slice(1)).join(' '))}</span>` : ''}`;
}

function renderBar() {
  const cost = fixCost(career), n = career.shop.racesLeft, had = $('hangar-bar').contains(focused());
  const more = onRoad(career.season) ? `Winnings so far: ${credits(career.season.run.purse)}, paid at the end.` : `${nextNote()} New junk yard ads in ${n} race${n === 1 ? '' : 's'}.`;
  $('hangar-bar').innerHTML = `<span class="purse">${credits(career.credits)}</span><span class="sub">${escapeHtml(podSummary(career))} ${more}</span>`
    + (cost ? `<button data-do="fix"${budget(career) ? '' : ' disabled'}>${fixLabel(cost)}</button>` : '')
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
  const walking = onFoot(), show = state.panel === 'slot' || (onTour() && !state.panel && !tourLooksAway());
  for (const above of [true, false]) {
    const placed = [], step = above ? -28 : 28;
    for (const t of tags.filter((x) => !PLACES[x.id] && ABOVE.has(x.id) === above).sort((a, b) => a.p.x - b.p.x)) {
      t.el.classList.toggle('hide', !show);
      t.el.classList.toggle('on', state.panel === 'slot' && state.slot === t.id);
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
  } else if (kind === 'none') { after = specWith(career, state.slot, 'none'); name = 'without them'; }
  else if (kind === 'repair') {
    const item = fittedItem(career, state.slot);
    if (item) { after = specWith(career, state.slot, repaired(item)); name = 'once it is repaired'; }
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
  if (state.panel && !onTour() && isList($('hangar-panel')) && listKeys($('hangar-panel'), pressed)) return;
  if (state.panel && !onTour() && isCalendar($('hangar-panel'))) {
    const used = calendarKeys($('hangar-panel'), pressed, career.season);
    if (used === 'draw') renderPanel(); else if (used && used !== true) used.click();
    if (used) return;
  }
  if (pressed.has('Escape') || pressed.has('Backspace')) {
    if (onTour()) { endTour(); feet(); } else if (!closePanel() && pressed.has('Escape')) handlers.leave();     // Backspace and Circle only close
    return;
  }
  const walking = onFoot();
  if (pressed.has('KeyG') || (walking && pressed.has('Tab'))) { if (state.panel === 'list') closePanel(); else if (!onTour()) openPanel('list'); return; }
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

/** L1 and R1: the next page of a panel that has them, or the next part. */
function turnPage(step) {
  if (state.panel === 'slot') {
    const slots = SLOTS.map(([slot]) => slot);
    openPanel('slot', slots[(slots.indexOf(state.slot) + step + slots.length) % slots.length]);
    return;
  }
  const buttons = [...$('hangar-panel').querySelectorAll(PAGE_ROWS.map((name) => `.setting-row [data-do="${name}"]:not(:disabled)`).join())];
  const next = buttons[(buttons.findIndex((b) => b.classList.contains('on')) + step + buttons.length) % buttons.length];
  if (!next) return;
  const { do: action, id } = next.dataset;
  next.click();
  if (!fills($('hangar-panel'))) $('hangar-panel').querySelector(`[data-do="${action}"][data-id="${id}"]`)?.focus();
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
    what = spare ? `${escapeHtml(itemTitle(spare))} <span>${onRoad(career.season) ? 'packed' : 'on the rack'}</span>` : spot.rack ? `${escapeHtml(slotName(spot.slot))} rack <span>${spares || 'No'} spare${spares === 1 ? '' : 's'}</span>` : `${escapeHtml(slotName(spot.slot))} <span>${slotNote(spot.slot)}</span>`;
  } else if (spot) what = `${PLACES[spot.kind][0]} <span>${escapeHtml(PLACE_NOTES[spot.kind] ?? '')}</span>`;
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
  // A list covers the whole room, so there is no need to draw it.
  const list = !!state.panel && fills($('hangar-panel')), wide = list || state.panel === 'sponsors';
  if (wide) takePictures($('hangar-panel'));
  room.setInset(state.panel && !wide ? $('hangar-panel').offsetWidth : 0, $('hangar-stats').offsetWidth);
  const bench = state.panel === 'build';
  if (bench) room.setInset(0, 0);
  room.showStand(isThere('build') && !bench);
  if (!list) room.drawHangar(dt);
  if (bench) benchView.draw(dt, benchPieces(career), $('hangar-panel'));
  placeTags();
  if (onTour()) light();
}
let signShown = false;
