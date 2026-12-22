/**
 * The hangar: the career's home. Everything a career does starts here, by clicking on things in the room
 * (hangarScene.js draws it): the parts on your pod and the spares on the racks to fit and repair them, the
 * race board to race, the workbench for trims and paint, your home track's map, and the door to the junk
 * shop. Results come back here.
 *
 * One panel at a time opens on the left; your pod's stats stay on the right, and show before and after
 * whenever you point at a part you could fit, buy or repair. Name tags on the pod and the places are
 * buttons, so the keyboard reaches everything the mouse does.
 *
 * The career itself is in shared/career.js and garage.js. main.js runs the races: this calls
 * handlers.race(pick), handlers.testRun(trackId, pod) and handlers.leave().
 */
import { SLOTS, PARTS, MAKERS, BASE_PARTS, TRIMS, describeStats, partStats, rollQuality, startCondition } from '../shared/parts.js';
import { garageSpec, specWith, spareItems, fittedItem, fitItem, isFreePart, itemStats, condWords, repairCost, repairItem, replacementPrice,
  buyReplacement, fixCost, fixEverything, buyListing, sellItem, sellPrice, SHOP_RESTOCK_RACES } from '../shared/garage.js';
import { canRace, missingSlots, setHome, LOANER_SPEC } from '../shared/career.js';
import { podStats, compareBuilds, topSpeedKmh, STAT_GROUPS, STAT_RANGE } from '../shared/podBuild.js';
import { TRACKS, trackDef, trackTags, isSprint, isTrackId } from '../shared/tracks.js';
import { CUPS, cupDef, isCupId } from '../shared/cups.js';
import { POINTS } from '../shared/tournament.js';
import { DIFFICULTY_BLURBS, DIFFICULTY_NAMES } from '../shared/ai.js';
import { SPEC_SCHEMA, clone } from '../shared/podPresets.js';
import { formatTime } from '../shared/utils.js';
import { loadCareer, saveCareer } from './careerStore.js';
import { savedDifficulty, saveDifficulty } from './lobby.js';
import { toast } from './hud.js';
import * as room from './hangarScene.js';
import { renderer } from './scene.js';

const $ = (id) => document.getElementById(id);
const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const slotName = (slot) => SLOTS.find(([k]) => k === slot)[1];
const percent = (v) => `${Math.round(v * 100)}%`;
const credits = (n) => `${n.toLocaleString('en-GB')} cr`;

const PLACES = { board: ['Race board', 'R'], home: ['Home track', 'H'], shop: ['Junk shop', '1'], bench: ['Workbench', '2'] };
const PLACE_KEYS = { KeyR: 'board', KeyH: 'home', Digit1: 'shop', Digit2: 'bench', Numpad1: 'shop', Numpad2: 'bench' };

const state = {
  open: false,
  panel: null,            // 'slot' | 'board' | 'shop' | 'bench' | 'home' | null
  slot: null,             // the slot the slot panel is about
  item: null,             // the spare picked on the rack, lit in that panel
  choosing: false,        // the home panel: picking a track
  shownCredits: null,     // what the sign says: counts up to what you have
};
let career = null;
let handlers = { race: () => {}, testRun: () => {}, leave: () => {} };

/* ---------- The race board's pick, remembered in this browser ---------- */

const PICK_KEY = 'pod-proto.race-board';
const pick = loadPick();
function loadPick() {
  let raw = null;
  try { raw = JSON.parse(localStorage.getItem(PICK_KEY)); } catch { /* storage blocked or bad JSON */ }
  const track = (id, sprint) => (isTrackId(id) && isSprint(trackDef(id)) === sprint ? id : TRACKS.find((t) => isSprint(t) === sprint).id);
  return { mode: ['race', 'sprint', 'cup'].includes(raw?.mode) ? raw.mode : 'race', cup: isCupId(raw?.cup) ? raw.cup : CUPS[0].id,
    race: track(raw?.race, false), sprint: track(raw?.sprint, true), pod: raw?.pod === 'loaner' ? 'loaner' : 'garage' };
}
const savePick = () => { try { localStorage.setItem(PICK_KEY, JSON.stringify(pick)); } catch { /* not saved, still applied */ } };

/* ---------- Coming and going ---------- */

export function initHangar(h) {
  handlers = h;
  $('hangar').addEventListener('click', onClick);
  $('hangar').addEventListener('change', onChange);
  $('hangar').addEventListener('input', onInput);
  // Pointing at a part you could have shows what it would do to the pod, with the mouse or the keyboard.
  for (const type of ['pointerover', 'focusin']) $('hangar').addEventListener(type, (e) => {
    const card = e.target.closest?.('[data-preview]');
    if (card) preview(card.dataset.preview);
    else if (type === 'focusin' || e.target.closest?.('#hangar-panel')) preview(null);
  });
  $('hangar-panel').addEventListener('pointerleave', () => preview(document.activeElement?.closest?.('[data-preview]')?.dataset.preview ?? null));
  // Holding Enter must not run on from one panel's button into the next (or into a race).
  $('hangar').addEventListener('keydown', (e) => {
    if (e.repeat && ['Enter', 'Space'].includes(e.code)) e.preventDefault();
    // Typing in a field: the game doesn't see the key, so Esc lets go of the field here.
    if (e.code === 'Escape' && e.target.matches('input')) { e.target.blur(); closePanel(); }
  });
  const view = renderer.domElement;
  view.addEventListener('pointermove', (e) => { if (state.open) mouseAt = { x: e.clientX, y: e.clientY }; });
  view.addEventListener('pointerleave', () => { mouseAt = null; });
  view.addEventListener('click', (e) => {
    if (!state.open) return;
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
  $('hangar').classList.add('show');
  refresh(true);
  openPanel(panel);
  room.snap();
}

export function leaveHangar() {
  state.open = false;
  state.shownCredits = career?.credits ?? null;
  mouseAt = null;
  renderer.domElement.style.cursor = '';
  $('hangar').classList.remove('show');
}

/** Everything that follows from the career: the pod, the racks, the signs. rebuild: the pod itself changed. */
function refresh(rebuild = false) {
  if (rebuild) room.showPod(garageSpec(career));
  if (rebuild) room.showSpares(spareItems(career));
  room.lightBay(state.panel === 'slot' ? state.slot : null);
  room.showBoard(boardLines());
  showHomeMap();
  renderTags();
  renderBar();
  renderPanel();
  preview(null);
}

/** Saves a change to the career, says what happened and redraws. Keeps the keyboard where it was. */
function changed(result, rebuild) {
  if (result.ok) saveCareer(career);
  toast(result.text);
  const at = document.activeElement?.dataset?.do;
  refresh(rebuild && result.ok);
  if (document.activeElement === document.body && at) focusFirst();
}

/* ---------- Panels ---------- */

function openSpot(spot) {
  if (spot.kind === 'slot') openPanel('slot', spot.slot, spot.item ?? null);
  else openPanel(spot.kind);
}

function openPanel(panel, slot = null, item = null) {
  Object.assign(state, { panel, slot, item, choosing: panel === 'home' && !career.home });
  $('hangar-panel').classList.toggle('show', !!panel);
  $('hangar').dataset.panel = panel ?? '';
  room.lookAt(panel && panel !== 'slot' ? panel : 'pod', panel === 'slot' ? slot : null);
  room.lightBay(panel === 'slot' ? slot : null);
  renderPanel();
  preview(null);
  $('hangar-panel').scrollTop = 0;
  if (panel) focusFirst();
  else document.activeElement?.blur?.();
}

/** Closes the open panel, with the keyboard back on what opened it. Returns false if none was open. */
function closePanel() {
  if (!state.panel) return false;
  const from = state.panel === 'slot' ? state.slot : state.panel;
  openPanel(null);
  const tag = $('hangar-tags').querySelector(`[data-tag="${from}"]`);
  tag?.classList.remove('hide');
  tag?.focus();
  return true;
}

function focusFirst() {
  const panel = $('hangar-panel');
  (panel.querySelector('.picked button:not(:disabled)') ?? panel.querySelector('button.primary:not(:disabled)')
    ?? panel.querySelector('button:not(:disabled):not([data-do="close"])') ?? panel.querySelector('button'))?.focus();
}

function renderPanel() {
  const panel = $('hangar-panel');
  if (!state.panel) { panel.innerHTML = ''; return; }
  const at = document.activeElement, key = panel.contains(at) ? `[data-do="${at.dataset.do}"]${at.dataset.id ? `[data-id="${at.dataset.id}"]` : ''}` : null;
  const [title, body] = { slot: slotPanel, board: boardPanel, shop: shopPanel, bench: benchPanel, home: homePanel }[state.panel]();
  panel.innerHTML = `<div class="hangar-head"><h1>${escapeHtml(title)}</h1><button data-do="close">Close</button></div>${body}`;
  if (key && at.dataset.do) panel.querySelector(`${key}:not(:disabled)`)?.focus();
  panel.querySelector('.track-list .on')?.scrollIntoView({ block: 'nearest' });   // a long list scrolls by itself
}

/** Gains and costs in two short lines. */
function changeLines({ better, worse }, none = 'Drives the same.') {
  const line = (cls, mark, rows) => (rows.length ? `<div class="${cls}">${mark} ${rows.map((r) => escapeHtml(r.text ?? r)).join(', ')}</div>` : '');
  return line('gain', '&#9650;', better) + line('cost', '&#9660;', worse) || `<div class="even">${none}</div>`;
}

/** A part's name, maker, condition and roll. */
function partHead(item) {
  const part = PARTS[item.slot][item.part], roll = rollQuality(part, item.roll);
  return `<div class="part-name">${escapeHtml(part.name)} <span class="maker">${MAKERS[part.maker].short}</span></div>`
    + `<div class="cond ${condClass(item.cond)}">${escapeHtml(condWords(item))}${roll ? ` · rolled ${roll.word}` : ''}</div>`;
}
const condClass = (cond) => (cond < 0.35 ? 'bad' : cond < 0.75 ? 'worn' : 'fine');

/** What a part (owned or for sale) would change if it went on the pod. An empty slot is compared with a new stock part. */
function changeFrom(item, slot = item.slot) {
  const empty = career.fitted[slot] === null;
  return compareBuilds(empty ? specWith(career, slot, { part: BASE_PARTS[slot], cond: 1 }) : garageSpec(career), specWith(career, slot, item));
}

/** One slot: what is on the pod, its repair, and every spare that could go there. */
function slotPanel() {
  const slot = state.slot, item = fittedItem(career, slot);
  const spares = spareItems(career, slot);
  let on;
  if (item) {
    const { gains, costs } = describeStats(itemStats(item));
    const cost = repairCost(item);
    on = `<div class="card-part fitted"${cost ? ' data-preview="repair"' : ''}>${partHead(item)}<div class="blurb">${escapeHtml(PARTS[slot][item.part].blurb)}</div>
      <div class="against">The part itself, against stock:</div>${changeLines({ better: gains, worse: costs }, 'This is the baseline.')}`
      + (cost ? `<div class="against">Repaired to 100%:</div>${changeLines(repairGain(item), 'A stronger start to the next race.')}
        <button data-do="repair" data-id="${item.id}"${career.credits ? '' : ' disabled'}>Repair · ${credits(cost)}</button>` : '') + '</div>';
  } else if (career.fitted[slot] === 'none') {
    on = `<div class="card-part fitted"><div class="part-name">None</div>${changeLines(asRows(describeStats(partStats(slot, PARTS[slot].none))))}</div>`;
  } else {
    const price = replacementPrice(slot);
    on = `<div class="card-part fitted"><div class="part-name">Empty</div><div class="cond bad">Scrapped in the crash. The pod can't race without one.</div>
      <button data-do="replace" data-id="${slot}"${price > career.credits ? ' disabled' : ''}>Reconditioned stock part · ${credits(price)}</button></div>`;
  }
  const cards = spares.map((it) => `<div class="card-part${it.id === state.item ? ' picked' : ''}" data-preview="item:${it.id}">${partHead(it)}
    <div class="against">On your pod:</div>${changeLines(changeFrom(it))}
    <button data-do="fit" data-id="${it.id}">Fit</button></div>`);
  if (isFreePart(slot, 'none') && career.fitted[slot] !== 'none') {
    cards.push(`<div class="card-part" data-preview="none"><div class="part-name">None</div><div class="against">On your pod:</div>${changeLines(changeFrom('none', slot))}
      <button data-do="fit" data-id="none">Take it off</button></div>`);
  }
  const sale = career.shop.stock.filter((l) => l.slot === slot);
  return [slotName(slot), `<h2>On the pod</h2>${on}<h2>On the rack</h2>${cards.join('') || '<div class="sub">No spares for this slot.</div>'}`
    + (sale.length ? `<h2>In the junk shop now</h2>${sale.map(listingCard).join('')}` : '')];
}
const asRows = ({ gains, costs }) => ({ better: gains, worse: costs });

/** What repairing a fitted part gives back: how the pod drives, and the Condition it starts a race with. */
function repairGain(item) {
  const now = garageSpec(career), after = specWith(career, item.slot, { ...item, cond: 1 });
  const change = compareBuilds(now, after), a = startCondition(now), b = startCondition(after);
  for (const zone of ['engine', 'cockpit']) if (b[zone] - a[zone] > 0.004) change.better.push({ text: `${zone === 'engine' ? 'engines start' : 'cockpit starts'} at ${percent(b[zone])}, not ${percent(a[zone])}` });
  return change;
}

function listingCard(l) {
  const short = l.price > career.credits;
  return `<div class="card-part" data-preview="listing:${l.id}">${partHead(l)}<div class="against">${escapeHtml(slotName(l.slot))}, on your pod:</div>${changeLines(changeFrom(l))}
    <button data-do="buyfit" data-id="${l.id}"${short ? ' disabled' : ''}>Buy and fit · ${credits(l.price)}</button>
    <button data-do="buy" data-id="${l.id}"${short ? ' disabled' : ''}>For the rack</button>${short ? `<span class="sub"> ${credits(l.price - career.credits)} short</span>` : ''}</div>`;
}

function shopPanel() {
  const n = career.shop.racesLeft, spares = spareItems(career);
  return ['Junk shop', `<div class="sub">You have <b>${credits(career.credits)}</b>. Mostly used parts, from every maker. New stock every ${SHOP_RESTOCK_RACES} career races: next in ${n}.</div>
    <h2>For sale</h2>${career.shop.stock.map(listingCard).join('') || '<div class="sub">Sold out. Race to restock.</div>'}
    <h2>Sell your spares</h2>${spares.map((it) => `<div class="card-part slim">${partHead(it)}<button data-do="sell" data-id="${it.id}">Sell · ${credits(sellPrice(it))}</button></div>`).join('')
      || '<div class="sub">Nothing spare: every part you own is on the pod.</div>'}`];
}

const row = (name, options, current) => `<div class="menu-tabs setting-row">${options.map(([id, label, off]) =>
  `<button data-do="${name}" data-id="${id}"${id === current ? ' class="on"' : ''}${off ? ' disabled' : ''}>${escapeHtml(label)}</button>`).join('')}</div>`;

/** The race board: what to race, where, against whom and in which pod, then Go. */
function boardPanel() {
  const cup = pick.mode === 'cup' ? cupDef(pick.cup) : null, ready = canRace(career), pod = ready ? pick.pod : 'loaner';
  const difficulty = savedDifficulty();
  const modes = [['race', 'Race'], ['sprint', 'Sprint'], ...CUPS.map((c) => [`cup:${c.id}`, c.name])];
  const tracks = cup
    ? `<div class="sub">${escapeHtml(cup.blurb)} ${cup.tracks.length} races, points for 1st to 6th (${POINTS.join(', ')}). The final top ${cup.prize.length} also win ${cup.prize.join(', ')} cr. Damage carries over; repairs between races.</div>`
      + cup.tracks.map((id, i) => `<div class="track-row"><b>${i + 1}. ${escapeHtml(trackDef(id).name)}</b><span class="tags">${escapeHtml(trackTags(trackDef(id)))}</span></div>`).join('')
    : `<div class="menu-buttons track-list">${TRACKS.filter((t) => isSprint(t) === (pick.mode === 'sprint')).map((t) =>
      `<button data-do="track" data-id="${t.id}"${t.id === pick[pick.mode] ? ' class="on"' : ''}>${escapeHtml(t.name)}<span class="tags">${escapeHtml(trackTags(t))}</span></button>`).join('')}</div>`;
  return ['Race board', `${row('mode', modes, cup ? `cup:${cup.id}` : pick.mode)}${tracks}
    <h2>AI drivers</h2>${row('difficulty', Object.entries(DIFFICULTY_NAMES), difficulty)}<div class="sub">${escapeHtml(DIFFICULTY_BLURBS[difficulty])}</div>
    <h2>Pod</h2>${podRow(pod, ready)}
    <div class="menu-buttons"><button data-do="go" class="primary">Go</button></div>`];
}

/** Your pod or the loaner, with your pod's state and the repairs it needs. */
function podRow(pod, ready, test = false) {
  const cost = fixCost(career);
  return row('pod', [['garage', 'Your pod', !ready], ['loaner', 'Loaner']], pod)
    + `<div class="sub">${escapeHtml(pod === 'loaner' ? `${ready ? '' : `${podSummary(career)} `}The scrap dealer's Backyard pod: free, its damage isn't yours to fix${test ? '' : ', and he keeps half the prize'}.` : podSummary(career))}</div>`
    + (cost ? `<button class="small" data-do="fix"${career.credits ? '' : ' disabled'}>${fixLabel(cost)}</button>` : '');
}
const fixLabel = (cost) => (career.credits >= cost ? `Fix everything · ${credits(cost)}` : `Fix what you can · ${credits(cost)} for all`);

/** One line on the garage pod: its condition on the grid, or what is missing. */
export function podSummary(c) {
  const missing = missingSlots(c);
  if (missing.length) return `Your pod can't race: no ${missing.map((slot) => slotName(slot).toLowerCase()).join(', ')}.`;
  const { engine, cockpit } = startCondition(garageSpec(c));
  return `Your pod: engines ${percent(engine)}, cockpit ${percent(cockpit)}.`;
}

/** What the board in the room says. */
function boardLines() {
  const cup = pick.mode === 'cup' ? cupDef(pick.cup) : null;
  return [cup ? cup.name : trackDef(pick[pick.mode]).name, cup ? `${cup.tracks.length} races for the cup` : pick.mode === 'sprint' ? 'Sprint' : 'Single race',
    `${DIFFICULTY_NAMES[savedDifficulty()]} AI`, '', `Raced ${career.record.races}   Won ${career.record.wins}   Podiums ${career.record.podiums}`];
}

/** Your home track: pick one of your open tracks, then test on it as often as you like. */
function homePanel() {
  if (state.choosing) {
    return ['Home track', `<div class="sub">Pick one of your open tracks as home. It is always open for test runs: just you and the clock, no prize, and no damage to pay for. You can move house whenever you like.</div>
      <div class="menu-buttons track-list">${TRACKS.filter((t) => career.unlocks.tracks.includes(t.id)).map((t) =>
        `<button data-do="sethome" data-id="${t.id}"${t.id === career.home ? ' class="on"' : ''}>${escapeHtml(t.name)}<span class="tags">${escapeHtml(trackTags(t))}</span><span>${escapeHtml(t.blurb)}</span></button>`).join('')}</div>`];
  }
  const t = trackDef(career.home), times = career.times[t.id], ready = canRace(career);
  return ['Home track', `<div class="part-name">${escapeHtml(t.name)}</div><div class="sub"><span class="tags">${escapeHtml(trackTags(t))}</span></div>
    <table class="times"><tr><td>Your best ${isSprint(t) ? 'run' : 'lap'}</td><td>${times ? formatTime(times.best) : 'Not set yet'}</td></tr>
    <tr><td>Latest test</td><td>${times ? `${formatTime(times.last)}${times.last > times.best ? ` (+${(times.last - times.best).toFixed(2)} s)` : ' (your best)'}` : '--'}</td></tr></table>
    <div class="sub">You alone against the clock. No prize, and the crew puts the pod back as it was, so fit a part and see what it is worth.</div>
    <h2>Pod</h2>${podRow(ready ? pick.pod : 'loaner', ready, true)}
    <div class="menu-buttons"><button data-do="test" class="primary">Test run</button><button data-do="movehome" class="back">Pick another home track</button></div>`];
}

function showHomeMap() {
  if (!career.home) { room.showMap({ name: 'HOME TRACK', points: null, lines: ['Not picked yet'] }); return; }
  const t = trackDef(career.home), times = career.times[t.id];
  room.showMap({ name: t.name.toUpperCase(), points: t.controlPoints, open: !!t.open, lines: [times ? `BEST ${formatTime(times.best)}` : 'NO TIME YET'] });
}

/** Trims, the thermostat and the paint: all free. */
function benchPanel() {
  const spec = garageSpec(career);
  let group = '', html = '<div class="sub">Trims and paint are free. Trims show on the stats as you move them.</div>';
  for (const [g, path, label, type, opts] of SPEC_SCHEMA) {
    if (path === 'flaps.target' && spec.flaps.system !== 'auto') continue;    // only the thermostat has a target
    if (g !== group) { group = g; html += `<h2>${g}</h2>`; }
    const [part, field] = path.split('.'), value = spec[part][field], id = `bench-${path.replace('.', '-')}`;
    const input = type === 'select' ? `<select id="${id}" data-look="${path}">${opts.map((o) => `<option${o === value ? ' selected' : ''}>${o}</option>`).join('')}</select>`
      : `<input id="${id}" data-look="${path}" type="${type}" value="${value}"${type === 'color' ? '' : ` min="${opts[0]}" max="${opts[1]}" step="${opts[2] ?? 1}"`}>`;
    html += `<div class="bench-row"><label for="${id}">${label}</label>${input}<span class="val">${benchValue(path, value)}</span></div>`;
    const trim = TRIMS.find(([k]) => `trim.${k}` === path);
    if (trim) html += `<div class="sub">${escapeHtml(trim[2][0].toUpperCase() + trim[2].slice(1))}</div>`;
  }
  return ['Workbench', html];
}
const benchValue = (path, v) => (typeof v !== 'number' || path === 'livery.number' ? '' : path.startsWith('trim.') ? `${v > 0 ? '+' : ''}${percent(v)}` : percent(v));

let podStale = 0;                        // the bench changed the pod: rebuild it once the slider rests
function onInput(e) {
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
function onChange(e) { if (e.target.matches('select')) e.target.blur(); }

/* ---------- Clicks ---------- */

const actions = {
  close: () => closePanel(),
  leave: () => handlers.leave(),
  open: (id) => openPanel(id),
  slot: (id) => openPanel('slot', id),
  fit: (id) => {
    const slot = state.slot, item = career.items.find((it) => it.id === id) ?? 'none';
    fitNow(slot, id, changeFrom(item, slot), item === 'none' ? 'Taken off' : `Fitted ${PARTS[slot][item.part].name}`);
  },
  repair: (id) => changed(repairItem(career, id), true),
  replace: (id) => changed(buyReplacement(career, id), true),
  fix: () => changed(fixEverything(career), true),
  buy: (id) => { const r = buyListing(career, id); changed({ ...r, text: r.ok ? `${r.text}. It is on the rack` : r.text }, true); },
  buyfit: (id) => {
    const listing = career.shop.stock.find((l) => l.id === id);
    if (!listing) return;
    const change = changeFrom(listing), result = buyListing(career, id);
    if (!result.ok) { changed(result); return; }
    fitNow(listing.slot, result.item.id, change, result.text);
  },
  sell: (id) => changed(sellItem(career, id), true),
  mode: (id) => { const [mode, cup] = id.split(':'); pick.mode = mode; if (cup) pick.cup = cup; picked(); },
  track: (id) => { pick[pick.mode] = id; picked(); $('hangar-panel').querySelector('[data-do="go"]').focus(); },
  difficulty: (id) => { saveDifficulty(id); picked(); },
  pod: (id) => { pick.pod = id; picked(); },
  go: () => handlers.race({ mode: pick.mode, cup: pick.cup, track: pick[pick.mode], pod: canRace(career) ? pick.pod : 'loaner' }),
  sethome: (id) => { setHome(career, id); state.choosing = false; changed({ ok: true, text: `${trackDef(id).name} is home` }); focusFirst(); },
  movehome: () => { state.choosing = true; renderPanel(); focusFirst(); },
  test: () => handlers.testRun(career.home, canRace(career) ? pick.pod : 'loaner'),
};
function picked() { savePick(); renderPanel(); preview(null); room.showBoard(boardLines()); }

/** Fits a part and says what it did for the pod. */
function fitNow(slot, id, change, text) {
  const ok = fitItem(career, slot, id);
  const best = [...change.better.slice(0, 2), ...change.worse.slice(0, 1)].map((r) => r.text).join(', ');
  state.item = null;
  changed({ ok, text: ok ? `${text}${best ? `: ${best}` : ''}` : 'That part doesn\'t go there' }, true);
}

function onClick(e) {
  const button = e.target.closest('[data-do]');
  if (button && !button.disabled) actions[button.dataset.do]?.(button.dataset.id);
}

/* ---------- Tags and the bar along the bottom ---------- */

function renderTags() {
  const at = $('hangar-tags').contains(document.activeElement) ? document.activeElement.dataset.tag : null;
  $('hangar-tags').innerHTML = SLOTS.map(([slot, label]) => {
    const item = fittedItem(career, slot), none = career.fitted[slot] === 'none';
    const cond = item ? `<b class="${condClass(item.cond)}">${percent(item.cond)}</b>` : none ? '<b>none</b>' : '<b class="bad">empty</b>';
    return `<button class="tag" data-tag="${slot}" data-do="slot" data-id="${slot}">${escapeHtml(label.replace(' and reheat', '').replace('Cooling f', 'F').replace('Fuel t', 'T'))} ${cond}</button>`;
  }).join('') + Object.entries(PLACES).map(([kind, [label, key]]) => `<button class="tag place" data-tag="${kind}" data-do="open" data-id="${kind}">${label} <b>${key}</b></button>`).join('');
  if (at) $('hangar-tags').querySelector(`[data-tag="${at}"]`)?.focus();
}

function renderBar() {
  const cost = fixCost(career), n = career.shop.racesLeft, had = $('hangar-bar').contains(document.activeElement);
  $('hangar-bar').innerHTML = `<span class="purse">${credits(career.credits)}</span><span class="sub">${escapeHtml(podSummary(career))} Junk shop restocks in ${n} race${n === 1 ? '' : 's'}.</span>`
    + (cost ? `<button data-do="fix"${career.credits ? '' : ' disabled'}>${fixLabel(cost)}</button>` : '')
    + '<button data-do="leave">Main menu [Esc]</button>';
  if (had) $('hangar-bar').querySelector('button:not(:disabled)')?.focus();
}

/**
 * Puts each slot's tag just above or below its part, with a line to it. Tags that would cover one another step
 * further out. Places have theirs on them.
 */
const ABOVE = new Set(['nozzle', 'airBrakes', 'compressor', 'cockpit', 'rigging', 'engines']);
function placeTags() {
  const points = room.tagPoints(), left = state.panel ? $('hangar-panel').offsetWidth + 8 : 8;
  const right = innerWidth - $('hangar-stats').offsetWidth - 24;
  const tags = [...$('hangar-tags').children].map((el) => ({ el, id: el.dataset.tag, p: points[el.dataset.tag], w: el.offsetWidth }));
  const lines = [];
  const show = !state.panel || state.panel === 'slot';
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
    t.el.classList.toggle('hide', !!state.panel || !t.p.front);
  }
  $('hangar-lines').firstElementChild.setAttribute('d', lines.join(''));
}

/* ---------- Stats, before and after ---------- */

/** what: 'item:<owned id>', 'listing:<shop id>', 'none', 'repair', or null for the pod as it is. */
function preview(what) {
  let after = null, name = '';
  const [kind, id] = (what ?? '').split(':');
  if (kind === 'item' || kind === 'listing') {
    const item = (kind === 'item' ? career.items : career.shop.stock).find((it) => it.id === id);
    if (item) { after = specWith(career, item.slot, item); name = `with the ${PARTS[item.slot][item.part].name}`; }
  } else if (kind === 'none') { after = specWith(career, state.slot, 'none'); name = 'without them'; }
  else if (kind === 'repair') {
    const item = fittedItem(career, state.slot);
    if (item) { after = specWith(career, state.slot, { ...item, cond: 1 }); name = 'once it is repaired'; }
  }
  renderStats(after, name);
}

function renderStats(after, name) {
  const loaner = !after && (state.panel === 'board' || state.panel === 'home') && (pick.pod === 'loaner' || !canRace(career));
  const spec = loaner ? LOANER_SPEC : garageSpec(career);
  const now = podStats(spec, 1), then = after ? podStats(after, 1) : null;
  const at = (v) => Math.max(0, Math.min(100, 50 + ((v - 1) / STAT_RANGE) * 50));
  const speeds = then ? topSpeedKmh(then) - topSpeedKmh(now) : 0;
  let html = `<h1>${loaner ? 'The loaner' : 'Your pod'}</h1><div class="sub">${then ? `Now, and ${escapeHtml(name)}` : 'Against a pod on new stock parts (the middle line)'}</div>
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
  if (pressed.has('Escape') || pressed.has('Backspace')) { if (!closePanel()) handlers.leave(); return; }
  for (const [code, place] of Object.entries(PLACE_KEYS)) if (pressed.has(code)) { openPanel(place); return; }
  const across = pressed.has('ArrowRight') ? 1 : pressed.has('ArrowLeft') ? -1 : 0;
  const along = across || (pressed.has('ArrowDown') || pressed.has('Tab') ? 1 : pressed.has('ArrowUp') ? -1 : 0);
  if (!along) return;
  const at = document.activeElement, inRow = at?.closest?.('.setting-row');
  if (across && inRow) {
    const buttons = [...inRow.querySelectorAll('button:not(:disabled)')];
    const next = buttons[(buttons.indexOf(at) + across + buttons.length) % buttons.length];
    const { do: action, id } = next.dataset;
    next.focus();
    next.click();
    $('hangar-panel').querySelector(`[data-do="${action}"][data-id="${id}"]`)?.focus();
    return;
  }
  // With a panel open the arrows stay in it. Otherwise they go round the room, left to right.
  const stops = state.panel
    ? [...$('hangar-panel').querySelectorAll('button:not(:disabled), input, select')].filter((b) => !b.closest('.setting-row') || b.classList.contains('on') || b === at)
    : [...$('hangar-tags').querySelectorAll('.tag:not(.hide)')].sort((a, b) => a.getBoundingClientRect().x - b.getBoundingClientRect().x)
      .concat([...$('hangar-bar').querySelectorAll('button:not(:disabled)')]);
  const k = stops.indexOf(at);
  stops[k < 0 ? (along > 0 ? 0 : stops.length - 1) : (k + along + stops.length) % stops.length]?.focus();
}

let mouseAt = null;
export function drawHangarFrame(dt) {
  // The credits sign counts to what you have now.
  if (state.shownCredits !== career.credits || !signShown) {
    const left = career.credits - state.shownCredits, step = Math.sign(left) * Math.max(1, Math.abs(left) * Math.min(1, dt * 4));
    state.shownCredits = Math.abs(left) <= Math.abs(step) ? career.credits : Math.round(state.shownCredits + step);
    room.showSign(`${state.shownCredits.toLocaleString('en-GB')} CR`);
    signShown = true;
  }
  if (podStale > 0) { podStale -= dt; if (podStale <= 0) room.showPod(garageSpec(career)); }
  if (mouseAt) {
    const found = room.spotAt(mouseAt.x, mouseAt.y);
    room.hover(found);
    renderer.domElement.style.cursor = found ? 'pointer' : '';
    mouseAt = null;
  }
  room.setInset(state.panel ? $('hangar-panel').offsetWidth : 0, $('hangar-stats').offsetWidth);
  room.drawHangar(dt);
  placeTags();
}
let signShown = false;
