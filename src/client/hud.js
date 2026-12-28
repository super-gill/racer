/**
 * HUD: lap, position, timers, speed, fuel, heat, damage and lever displays, warnings, messages,
 * minimap and the results table. Reads simulation state; never changes it.
 */
import * as THREE from 'three';
import { SAMPLE_SPACING, SPEED_DISPLAY } from '../shared/config.js';
import { isSprint } from '../shared/tracks.js';
import { fuelCapacity, redLineOf } from '../shared/podBuild.js';
import { track, trackInfo, shortcuts, ramps, routes, routePoint, heatAt, raceLaps, raceFraction, lapSamples, startIndex, finishIndex, openCourse, courseLo, courseHi, gates, pitLane, pitBox, wallAt, faults, gardens, vents, rockfalls, indexDelta } from '../shared/track.js';
import { inVent, gardenDepth } from '../shared/hazards.js';
import { inPitLimiter } from '../shared/pits.js';
import { race, pods, standings, bestRun } from '../shared/race.js';
import { clamp, formatTime } from '../shared/utils.js';
import { wreckSpeed } from '../shared/damage.js';
import { tankLevel } from '../shared/fuelTanks.js';
import { fuelToFinish } from '../shared/physics.js';
import { heatTargetOf, hasReheatMode } from '../shared/flaps.js';
import { waterCapacity } from '../shared/water.js';
import { FUEL_MAP_NAMES, sanitizeFuelMap } from '../shared/fuelMap.js';
import { tuning } from '../shared/tuning.js';
import { draftDrag } from '../shared/aero.js';
import { kickHelps } from '../shared/tangle.js';
import { $, escapeHtml } from './dom.js';
import { storage } from './storage.js';
import { client } from './state.js';
import { slideCatchName } from './gamepad.js';

const hudCache = {};
/** Only touches the DOM when the text actually changes. */
function setText(id, text) {
  if (hudCache[id] === text) return;
  hudCache[id] = text;
  $(id).textContent = text;
}

// HUD size: one scale for the whole HUD, picked with U and remembered in this browser.
export const HUD_SIZES = [
  { name: 'Small', scale: 1 },        // the original size
  { name: 'Big', scale: 1.3 },        // default
  { name: 'Bigger', scale: 1.6 },
  { name: 'Huge', scale: 1.9 },
];
const HUD_SIZE_KEY = 'pod-proto.hud-size';
const DEFAULT_HUD_SIZE = 1;
let hudSize = DEFAULT_HUD_SIZE;
try {
  const saved = HUD_SIZES.findIndex((s) => s.name === storage.getItem(HUD_SIZE_KEY));
  if (saved >= 0) hudSize = saved;
} catch { /* storage blocked: use the default */ }

/** The biggest scale that still fits this window without panels running into each other (measured by eye at 1366 x 768 and 1600 x 900). */
const fitScale = () => Math.min(window.innerWidth / 880, window.innerHeight / 440);

function applyHudSize() {
  const { name, scale } = HUD_SIZES[hudSize];
  const fit = Math.max(1, fitScale());
  document.documentElement.style.setProperty('--hud-scale', Math.min(scale, fit).toFixed(3));
  setText('mode-hud', scale > fit ? `${name} (window max)` : name);
}
window.addEventListener('resize', applyHudSize);

/** Steps to the next HUD size (wrapping round), saves it and returns its name as shown. */
export function cycleHudSize() {
  hudSize = (hudSize + 1) % HUD_SIZES.length;
  try { storage.setItem(HUD_SIZE_KEY, HUD_SIZES[hudSize].name); } catch { /* not saved, still applied */ }
  applyHudSize();
  return hudCache['mode-hud'];
}
applyHudSize();

/** Settings page: the HUD size index (into HUD_SIZES) in use, and picking one. */
export const hudSizeIndex = () => hudSize;
export function setHudSize(index) {
  hudSize = (Number(index) + HUD_SIZES.length) % HUD_SIZES.length;
  hudSize = (hudSize + HUD_SIZES.length - 1) % HUD_SIZES.length;
  return cycleHudSize();
}

let centreTimer = 0, warnTimer = 0, toastTimer = 0;
const OVERHEAT = 0.85;           // engine heat that shows the Overheating warning; the overheat alarm starts here, or at the pod's red line if lower
/** What's going wrong with the HUD's pod this frame, for the alarms (alarms.js); null when it isn't racing. */
export let hudWarnings = null;
/** What the race display worked out this frame, for the dashboard (dashboard.js) to show too. Its texts are in hudText. */
export const hudState = { fuelPct: 0, needPct: 0, short: false, heatTarget: 0, handVents: false, course: '', heatTag: '', wash: '', tow: 0, warning: '', mouse: /** @type {any} */ (null) };
/** A text on the race display by element id, as last set. */
export const hudText = (id) => hudCache[id] ?? '';
let stallTimer = 0, stallText = '';
let localPod = null;

/** Sets which pod the HUD shows. */
export function hudFollow(pod) { localPod = pod; }

export function showCentre(text, seconds) { setText('center-msg', text); centreTimer = seconds; }
export function showWarning(text, seconds) { $('warn-msg').textContent = text; warnTimer = seconds; }
/** Your engine just stalled (a 'stall' event): flag it on the HUD for a moment, long enough to read. */
export function showStall(engineKey, smoke) {
  stallTimer = 0.9;
  stallText = `${engineKey === 'engineL' ? 'Left' : 'Right'} engine stall${smoke ? ': smoke' : ''}`;
}
export function toast(text) { const el = $('toast'); el.textContent = text; el.style.opacity = 1; toastTimer = 1.6; }

// Minimap: track drawn to an offscreen canvas (again whenever the track changes), pods drawn each frame.
// Drawn in 180 x 180 map units on a canvas MAP_RES times sharper, so it stays crisp when the HUD is scaled up.
const MAP_RES = 2;
const minimapCanvas = $('minimap');
minimapCanvas.width = minimapCanvas.height = 180 * MAP_RES;
const minimap = minimapCanvas.getContext('2d');
minimap.scale(MAP_RES, MAP_RES);
const mapImage = document.createElement('canvas');
mapImage.width = mapImage.height = 180 * MAP_RES;
let mapBounds = null, mapFor = null;
const toMap = (x, y) => [mapBounds.ox + x * mapBounds.scale, mapBounds.oy + y * mapBounds.scale];

function drawMapImage() {
  mapFor = trackInfo;
  const all = routes.flatMap((r) => r.pts);
  const xs = all.map((p) => p.x), ys = all.map((p) => p.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const scale = 150 / Math.max(maxX - minX, maxY - minY);
  mapBounds = { scale, ox: 90 - ((minX + maxX) / 2) * scale, oy: 90 - ((minY + maxY) / 2) * scale };
  const g = mapImage.getContext('2d');
  g.setTransform(MAP_RES, 0, 0, MAP_RES, 0, 0);
  g.clearRect(0, 0, 180, 180);
  if (openCourse) {
    // An open course: the open ground between the walls, faint, with the marked course drawn on it.
    g.fillStyle = 'rgba(255, 207, 138, 0.16)';
    g.beginPath();
    const edge = (side) => track.pts.map((p, i) => toMap(p.x + p.nx * side * wallAt(track, i, side), p.y + p.ny * side * wallAt(track, i, side)));
    [...edge(1), ...edge(-1).reverse()].forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.fill('evenodd');
  }
  g.strokeStyle = 'rgba(255, 207, 138, 0.55)';
  g.lineWidth = openCourse ? 3.5 : 5;
  g.beginPath();
  track.pts.forEach((p, i) => {
    const mid = openCourse ? (courseLo[i] + courseHi[i]) / 2 : 0;    // the marked course, where it swings aside
    const [x, y] = toMap(p.x + p.nx * mid, p.y + p.ny * mid);
    i ? g.lineTo(x, y) : g.moveTo(x, y);
  });
  if (track.closed) g.closePath();
  g.stroke();
  // Hot zones in orange over the track.
  g.strokeStyle = 'rgba(255, 110, 30, 0.9)';
  g.lineWidth = 3;
  track.pts.forEach((p, i) => {
    if (heatAt[i] <= 1) return;
    const q = track.pts[(i + 1) % track.count];
    const [ax, ay] = toMap(p.x, p.y), [bx, by] = toMap(q.x, q.y);
    g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
  });
  // Hazards: rock gardens in brown and furnace vents in red, on their side of the road; rockfalls as dots.
  const patchOnMap = (patch, colour) => {
    g.strokeStyle = colour;
    g.lineWidth = 2.5;
    g.beginPath();
    const mid = (patch.lo + patch.hi) / 2;
    for (let k = 0; k <= indexDelta(patch.from, patch.to); k++) {
      const p = track.pts[(patch.from + k) % track.count];
      const [x, y] = toMap(p.x + p.nx * mid, p.y + p.ny * mid);
      k ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.stroke();
  };
  for (const patch of gardens) patchOnMap(patch, '#7a4a28');
  for (const patch of vents) patchOnMap(patch, '#ff3b1e');
  g.fillStyle = '#e04a2a';
  for (const r of rockfalls) { const [x, y] = toMap(r.x, r.y); g.beginPath(); g.arc(x, y, 2, 0, Math.PI * 2); g.fill(); }
  // Shortcuts: thinner, as they are narrower. Ramps: a short bar across the track.
  g.strokeStyle = 'rgba(255, 207, 138, 0.55)';
  g.lineWidth = 3;
  for (const s of shortcuts) {
    g.setLineDash(s.covered || s.pit ? [3, 3] : []);
    g.strokeStyle = s.pit ? 'rgba(90, 168, 255, 0.8)' : 'rgba(255, 207, 138, 0.55)';
    g.beginPath();
    s.pts.forEach((p, i) => { const [x, y] = toMap(p.x, p.y); i ? g.lineTo(x, y) : g.moveTo(x, y); });
    g.stroke();
  }
  g.setLineDash([]);
  // Faults: a dark crack wall to wall, under the ramps laid across it.
  g.strokeStyle = '#1a0f08';
  g.lineWidth = 4;
  for (const f of faults) {
    const route = routes[f.route], p = route.pts[Math.min(route.count - 1, f.index + 2)];
    const [ax, ay] = toMap(p.x - p.nx * wallAt(route, f.index, -1), p.y - p.ny * wallAt(route, f.index, -1));
    const [bx, by] = toMap(p.x + p.nx * wallAt(route, f.index, 1), p.y + p.ny * wallAt(route, f.index, 1));
    g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
  }
  g.strokeStyle = '#e8b02a';
  g.lineWidth = 2;
  for (const r of ramps) {
    const w = r.halfWidth + 6;
    const [ax, ay] = toMap(r.x - r.nx * w, r.y - r.ny * w), [bx, by] = toMap(r.x + r.nx * w, r.y + r.ny * w);
    g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
  }
  // Checkpoint gates: a white tick across the course at each.
  g.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  g.lineWidth = 1.5;
  for (const gate of gates) {
    const p = track.pts[gate.index];
    const [ax, ay] = toMap(p.x + p.nx * gate.lo, p.y + p.ny * gate.lo), [bx, by] = toMap(p.x + p.nx * gate.hi, p.y + p.ny * gate.hi);
    g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
  }
  if (pitLane) {                                     // the pit boxes, in blue
    const p = pitLane.pts[Math.round((pitBox[0] + pitBox[1]) / 2)];
    const [px, py] = toMap(p.x, p.y);
    g.fillStyle = '#5aa8ff';
    g.fillRect(px - 2.5, py - 2.5, 5, 5);
  }
  const [sx, sy] = toMap(track.pts[startIndex].x, track.pts[startIndex].y);
  g.fillStyle = '#fff2dc';
  g.fillRect(sx - 3, sy - 3, 6, 6);
  if (!track.closed) {                               // a sprint's finish line and speed trap
    const [fx, fy] = toMap(track.pts[finishIndex].x, track.pts[finishIndex].y);
    g.fillStyle = '#5aa8ff';
    g.fillRect(fx - 3, fy - 3, 6, 6);
  }
}

function updateMinimap() {
  if (mapFor !== trackInfo) drawMapImage();
  minimap.clearRect(0, 0, 180, 180);
  minimap.drawImage(mapImage, 0, 0, 180, 180);
  for (const pod of pods) {
    const [x, y] = toMap(pod.x, pod.y);
    minimap.fillStyle = '#' + new THREE.Color(pod.color).getHexString();
    minimap.beginPath();
    minimap.arc(x, y, (pod === localPod ? 4.5 : 3.5), 0, Math.PI * 2);
    minimap.fill();
    if (pod === localPod) { minimap.strokeStyle = '#fff'; minimap.lineWidth = 1.5; minimap.stroke(); }
  }
}

// Mouse steering wheel, drawn like [<<<<<<<< O          ]: chevrons run out from the centre to the side
// the pod is turning (after the dead zone), the last one fading in part way. Along the bottom edge a red tick
// shows where the wheel itself is, and a dim band the dead zone round the centre. With the steering amount
// below 100% the cells the wheel can't reach are left blank.
const BALANCE_CELLS = 10;   // per side
function updateBalance(m) {
  const panel = $('hud-balance');
  panel.classList.toggle('show', m != null);
  if (!m) return;
  const text = $('balance-text');
  if (!m.locked) {
    text.className = 'free';
    setText('balance-text', m.paused ? 'Mouse free' : 'Click to capture mouse');
  } else {
    text.className = '';
    const key = `w${Math.round(m.balance * 100)}/${m.limit}`;
    if (hudCache['balance-text'] !== key) {
      hudCache['balance-text'] = key;
      const filled = Math.abs(m.balance) * BALANCE_CELLS;
      const cell = (i, glyph) => {
        const amount = clamp(filled - i, 0, 1);       // i counts out from the centre
        return amount <= 0 ? '<span class="off">·</span>' : `<span class="on" style="opacity:${(0.35 + 0.65 * amount).toFixed(2)}">${glyph}</span>`;
      };
      const reach = Math.ceil(m.limit * BALANCE_CELLS - 1e-9);
      const side = (dir) => Array.from({ length: BALANCE_CELLS }, (_, i) => (i >= reach ? ' ' : Math.sign(m.balance) === dir ? cell(i, dir < 0 ? '<' : '>') : '<span class="off">·</span>'));
      text.innerHTML = `[${side(-1).reverse().join('')} <span class="hub">O</span> ${side(1).join('')}]`;
    }
  }
  const mark = $('balance-mark');
  mark.style.display = m.locked ? 'block' : 'none';
  const dead = $('balance-dead');
  dead.style.display = m.locked && m.dead > 0 ? 'block' : 'none';
  dead.style.left = `${(50 - m.dead * 42).toFixed(2)}%`;
  dead.style.width = `${(m.dead * 84).toFixed(2)}%`;
  // Between the brackets: the panel's text spans about 8% to 92% of its width.
  mark.style.left = `${(50 + m.wheel * 42).toFixed(2)}%`;
}

/**
 * Updates everything on screen. modes: { control, camera, onGrid, mouse, pad, handVents } names for the mode panel;
 * onGrid is true on the race screen during the countdown, and lights is how many of the starting lights are on. qualifying: the runs so far (raceDay.js), or null. mouse: { wheel, balance, limit, rateName, dead, locked, paused } while
 * racing on mouse steering (or a steadied controller layout), otherwise null. pad is true with a controller.
 */
export function updateHud(dt, modes) {
  const me = localPod;
  if (!me) return;
  const runs = modes.qualifying ?? null;             // qualifying: { place, of, run, runs } (raceDay.js)
  setText('hud-pos', runs ? `${runs.place}/${runs.of}` : `${standings().indexOf(me) + 1}/${pods.length}`);
  setText('hud-time', formatTime(race.time));
  if (isSprint(trackInfo)) {
    // A sprint: distance to the finish, your top speed so far, and your speed through the trap.
    setText('hud-lap-label', 'To go');
    setText('hud-lap', formatDistance(me.finished ? 0 : (1 - raceFraction(me)) * lapSamples * SAMPLE_SPACING));
    setText('hud-laptime-label', 'Top');
    setText('hud-laptime', `${Math.round(me.topSpeed * SPEED_DISPLAY)} km/h`);
    setText('hud-best-label', 'Trap');
    setText('hud-best', me.trapSpeed == null ? '--' : `${Math.round(me.trapSpeed * SPEED_DISPLAY)} km/h`);
    if (runs) { setText('hud-lap-label', 'Qualifying'); setText('hud-lap', `${runs.run}/${runs.runs}`); setText('hud-best-label', 'Your best'); setText('hud-best', formatTime(bestRun(me))); }
  } else {
    const lap = clamp(me.highestLine + 1, 1, raceLaps);
    setText('hud-lap-label', runs ? 'Qualifying' : 'Lap');
    setText('hud-lap', runs ? `${runs.run}/${runs.runs}` : `${lap}/${raceLaps}`);
    setText('hud-laptime-label', 'Lap');
    setText('hud-laptime', formatTime(me.highestLine >= 0 && !me.finished && !me.fresh ? race.time - me.lapStart : 0));
    setText('hud-best-label', runs ? 'Your best' : 'Best');
    setText('hud-best', formatTime(runs ? bestRun(me) : me.bestLap));
  }
  setText('hud-spd', String(Math.round(me.speed * SPEED_DISPLAY)));
  setText('mode-ctrl', modes.control);
  setText('mode-cam', modes.camera);
  updateBalance(modes.mouse ?? null);
  hudState.mouse = modes.mouse ?? null;
  hudState.handVents = modes.handVents === true;
  $('mode-steer-row').style.display = $('mode-buttons-row').style.display = modes.mouse && !modes.pad ? '' : 'none';
  $('mode-pad-row').style.display = modes.pad ? '' : 'none';
  if (modes.mouse) setText('mode-steer', modes.mouse.rateName);
  // The cooler: the heat it holds (Q / E move it during a race), and where each engine's vents are now.
  const { engineL, engineR } = me.components;
  const heatTarget = heatTargetOf(me);
  const flapWord = (e) => (e.flapPos < 0.2 ? 'shut' : e.flapPos > 0.8 ? 'open' : 'part');
  setText('mode-flaps', modes.handVents ? 'By hand' : `${Math.round(heatTarget * 100)}%`);
  $('hud-heat').classList.toggle('by-hand', modes.handVents === true);   // no thermostat, so no target marker
  // Fuel map (fuelMap.js): picked with 1 / 2 / 3.
  const fuelMap = sanitizeFuelMap(me.fuelMap);
  setText('fuel-map', FUEL_MAP_NAMES[fuelMap]);
  setText('mode-fuel-map', FUEL_MAP_NAMES[fuelMap]);
  if (hudCache.fuelMapClass !== fuelMap) { hudCache.fuelMapClass = fuelMap; $('fuel-map').className = fuelMap; }
  // A cooler with a reheat mode says so while it is working (flaps.js).
  setText('heat-flaps', Math.max(engineL.afterburner, engineR.afterburner) > 0.5 && hasReheatMode(me) ? 'Reheat cooling on' : `Vents L ${flapWord(engineL)} R ${flapWord(engineR)}`);

  const redLine = redLineOf(me);                     // this pod's own red line (its engine parts, parts.js)
  for (const [id, engine] of [['heat-l', engineL], ['heat-r', engineR]]) {
    // Each heat bar shows its engine's vents: the cap on top fills from the middle as they open,
    // and the bar's outline goes green while they are mostly open.
    const vent = $(id === 'heat-l' ? 'flap-l' : 'flap-r');
    vent.firstElementChild.style.width = `${(engine.flapPos * 100).toFixed(0)}%`;
    vent.parentElement.classList.toggle('venting', engine.flapPos > 0.6);
    // Its outline goes orange while that intake swallows hot wash, and flashes red while the engine stalls (aero.js).
    vent.parentElement.classList.toggle('washed', (engine.wash ?? 0) > 0.2 || (engine.smoke ?? 0) > 0.2);
    vent.parentElement.classList.toggle('stalling', (engine.stall ?? 0) > 0);
    const el = $(id);
    el.style.height = `${(engine.flameout > 0 ? 100 : engine.heat * 100).toFixed(1)}%`;
    el.classList.toggle('hot', engine.heat > redLine || engine.flameout > 0);
  }
  // Heat gauge: the green sweet spot runs up to the red line, and a marker shows the heat the cooler holds.
  const gauge = `${tuning.heatSweetSpot}|${redLine}|${heatTarget}`;
  if (hudCache.gauge !== gauge) {
    hudCache.gauge = gauge;
    for (const bar of /** @type {any} */ (document.querySelectorAll('#hud-heat .heat-bar'))) {
      const sweet = bar.querySelector('.sweet'), target = bar.querySelector('.target');
      sweet.style.bottom = `${Math.min(tuning.heatSweetSpot, redLine - 0.05) * 100}%`;
      sweet.style.top = `${(1 - redLine) * 100}%`;
      bar.querySelector('.redline').style.top = `${(1 - redLine) * 100}%`;
      target.style.bottom = `${heatTarget * 100}%`;
    }
  }
  setText('heat-bonus', `+${Math.round(tuning.heatPowerBonus * (engineL.heat + engineR.heat) / 2 * 100)}%`);
  // Levers fill up from the centre line for forward, down for reverse.
  // The red marker is what the engine is actually giving: it lags the lever while the engine spools.
  const levers = [['lever-l', 'out-l', me.levers.left, engineL], ['lever-r', 'out-r', me.levers.right, engineR]];
  for (const [leverId, outId, value, engine] of levers) {
    const el = $(leverId);
    const h = `${(Math.abs(value) * 50).toFixed(1)}%`;
    el.style.height = h;
    el.style.bottom = value >= 0 ? '50%' : `calc(50% - ${h})`;
    el.classList.toggle('reverse', value < 0);
    const output = engine.power * (engine.reverser > 0.5 ? -1 : 1);
    $(outId).style.bottom = `calc(${(50 + output * 50).toFixed(1)}% - 1px)`;
  }
  // Condition of each part: green, amber once worn, red when close to giving out.
  for (const [id, part] of [['dmg-l', engineL], ['dmg-c', me.components.cockpit], ['dmg-r', engineR]]) {
    const el = $(id);
    el.style.width = `${(part.integrity * 100).toFixed(1)}%`;
    el.classList.toggle('worn', part.integrity < 0.75 && part.integrity >= 0.35);
    el.classList.toggle('bad', part.integrity < 0.35);
  }
  setText('dmg-wreck', String(Math.round(wreckSpeed(me) * SPEED_DISPLAY)));
  updateAeroRow(me, dt);
  const litL = engineL.afterburner > 0.5, litR = engineR.afterburner > 0.5;
  $('boost-tag').style.visibility = litL || litR ? 'visible' : 'hidden';
  if (litL || litR) setText('boost-tag', litL && litR ? 'Afterburner' : litL ? 'Left burner' : 'Right burner');
  const vent = me.state === 'racing' && inVent(me, race.time);
  $('heat-tag').style.visibility = vent || (me.state === 'racing' && heatAt[me.trackIndex] > 1) ? 'visible' : 'hidden';
  setText('heat-tag', vent ? 'Vent blast' : 'Slag heat');
  hudState.heatTag = $('heat-tag').style.visibility === 'visible' ? (vent ? 'VENT' : 'SLAG') : '';
  updateCourseTag(me);
  // Fuel, with a tick for what it takes to finish without afterburner. The rest is yours to burn.
  const tank = fuelCapacity(me);                    // percent of this pod's own tank (podBuild.js)
  const fuelPct = (me.fuel / tank) * 100;
  const needPct = me.active ? (fuelToFinish(me) / tank) * 100 : 0;
  const short = me.active && fuelPct < needPct;
  Object.assign(hudState, { fuelPct, needPct, short, heatTarget });
  for (const [id, key] of [['fuel-fill-l', 'engineL'], ['fuel-fill-r', 'engineR']]) {     // a tank on each engine (fuelTanks.js)
    $(id).style.width = `${(tankLevel(me, key) * 100).toFixed(1)}%`;
    $(id).classList.toggle('low', fuelPct < 15 || short);
  }
  $('fuel-need').style.left = `${clamp(needPct, 0, 100).toFixed(1)}%`;
  $('fuel-need').style.visibility = me.active ? 'visible' : 'hidden';
  setText('fuel-pct', String(Math.ceil(fuelPct)));
  const spare = Math.round(fuelPct - needPct);
  setText('fuel-spare', !me.active ? '' : short ? (pitLane ? 'pit for fuel' : 'short to finish') : `${spare} spare`);
  $('fuel-spare').classList.toggle('short', short);
  // Water injection: seconds left, on a pod that has it.
  const water = waterCapacity(me);
  $('water-row').style.display = water > 0 ? '' : 'none';
  if (water > 0) {
    $('water-fill').style.width = `${(clamp(me.water / water, 0, 1) * 100).toFixed(1)}%`;
    $('water-row').classList.toggle('on', me.waterFlow > 0);
    setText('water-left', me.water > 0 ? `${me.water.toFixed(1)} s` : 'empty');
  }

  // Warnings: flameouts, overheating, wrong way, low fuel. The alarms (alarms.js) sound from hudWarnings.
  hudWarnings = null;
  if (me.state === 'racing') {
    const out = [engineL.flameout > 0 && 'Left', engineR.flameout > 0 && 'Right'].filter(Boolean);
    const p = routePoint(me);
    const wrongWay = race.phase === 'racing' && me.speed > 10 && (me.vx * p.tx + me.vy * p.ty) < -5;
    let warning = '';
    if (kickHelps(me)) warning = `Caught: tap ${client.controlMode === 'pad' ? slideCatchName() : 'G'} to kick free`;
    else if (out.length) warning = `${out.join(' + ')} engine flameout`;
    else if (stallTimer > 0) warning = 'Compressor stall';
    else if (Math.max(engineL.heat, engineR.heat) > OVERHEAT) warning = 'Overheating';
    else if (Math.min(engineL.integrity, engineR.integrity, me.components.cockpit.integrity) < 0.2) warning = 'Critical damage';
    else if (wrongWay) warning = 'Wrong way';
    else if (me.penalty > 0) warning = `Missed a gate: held back ${me.penalty.toFixed(1)} s`;
    else if (short && race.phase === 'racing' && !me.pit) warning = pitLane ? 'Not enough fuel to finish: pit lane before the line' : 'Not enough fuel to finish';
    else if (fuelPct < 15) warning = 'Low fuel';
    const heat = Math.max(engineL.heat, engineR.heat);
    const overheatFrom = Math.min(OVERHEAT, redLine);
    const racing = race.phase === 'racing' && !me.finished;
    hudWarnings = {
      heat, overheatFrom,
      overheat: heat > overheatFrom && !out.length,
      critical: Math.min(engineL.integrity, engineR.integrity, me.components.cockpit.integrity) < 0.2,
      wrongWay,
      short: short && racing && !me.pit,
      lowFuel: fuelPct < 15 && racing,
    };
    if (warning) { $('warn-msg').textContent = warning; $('warn-msg').classList.add('blink'); warnTimer = 0.1; }
  }

  // The starting lights, as on the gantry (scene.js), for the views that don't have it in the picture.
  const lights = $('start-lights'), lit = modes.onGrid ? modes.lights : 0;
  lights.classList.toggle('show', modes.onGrid === true);
  if (hudCache.lights !== lit) { hudCache.lights = lit; [...lights.children].forEach((lamp, i) => lamp.classList.toggle('on', i < lit)); }
  if (modes.onGrid) {
    setText('center-msg', '');
    centreTimer = 0;
  } else if (me.pit && me.pit.phase !== 'done' && me.state === 'racing') {
    // In the pit box: the crew's countdown.
    setText('center-msg', me.pit.phase === 'service' ? `Pit crew ${Math.max(0, me.pit.total - me.pit.time).toFixed(1)}` : 'Pit stop');
  } else if (centreTimer > 0) {
    centreTimer -= dt;
    if (centreTimer <= 0) setText('center-msg', '');
  } else {
    setText('center-msg', '');
  }
  if (warnTimer > 0) { warnTimer -= dt; if (warnTimer <= 0) { $('warn-msg').textContent = ''; $('warn-msg').classList.remove('blink'); } }
  hudState.warning = warnTimer > 0 ? $('warn-msg').textContent : '';
  if (toastTimer > 0) { toastTimer -= dt; if (toastTimer <= 0) $('toast').style.opacity = 0; }

  if ($('results-screen').classList.contains('show')) renderResults();
  updateMinimap();
}

/** Open courses: on the rough, held to the pit lane limit, or held back after missing a gate. */
function updateCourseTag(me) {
  const racing = me.state === 'racing';
  const kind = !racing ? '' : me.penalty > 0 ? 'penalty' : inPitLimiter(me) || me.pit ? 'pit' : (me.rough ?? 0) > 0.3 ? 'rough' : '';
  hudState.course = kind;
  const tag = $('course-tag');
  tag.style.visibility = kind ? 'visible' : 'hidden';
  if (!kind) return;
  setText('course-tag', kind === 'penalty' ? 'Gate missed' : kind === 'pit' ? 'Pit limiter' : gardenDepth(me) > 0.3 ? 'Rock garden' : 'Rough ground');
  if (hudCache.courseTag !== kind) { hudCache.courseTag = kind; tag.className = kind === 'rough' ? '' : kind; }
}

/**
 * The aero row: how much tow you are getting (the tag fills blue, and says how much drag it saves),
 * hot jet wash or smoke going into your intakes (and a stall, for a moment after one), and air brakes.
 */
function updateAeroRow(me, dt) {
  const racing = me.state === 'racing';
  const saved = racing ? Math.round((1 - draftDrag(me)) * 100) : 0;
  const tow = racing ? clamp(me.draft ?? 0, 0, 1) : 0;
  const tag = $('draft-tag');
  setText('draft-tag', saved >= 2 ? `Tow -${saved}% drag` : 'No tow');
  tag.classList.toggle('on', saved >= 2);
  tag.style.setProperty('--tow', `${Math.round(tow * 100)}%`);

  const { engineL, engineR } = me.components;
  const wash = Math.max(engineL.wash ?? 0, engineR.wash ?? 0), smoke = Math.max(engineL.smoke ?? 0, engineR.smoke ?? 0);
  if (stallTimer > 0) stallTimer -= dt;
  const kind = !racing ? '' : stallTimer > 0 ? 'stall' : smoke > 0.2 && smoke >= wash ? 'smoke' : wash > 0.2 ? 'wash' : '';
  hudState.wash = kind;
  hudState.tow = saved;
  const washTag = $('wash-tag');
  washTag.style.visibility = kind ? 'visible' : 'hidden';
  if (kind) setText('wash-tag', kind === 'stall' ? stallText : kind === 'smoke' ? 'Smoke in intakes' : 'Hot wash');
  washTag.classList.toggle('smoke', kind === 'smoke');
  washTag.classList.toggle('stall', kind === 'stall');
  const left = engineL.airBrake > 0.2, right = engineR.airBrake > 0.2;
  $('brake-tag').style.visibility = racing && (left || right) ? 'visible' : 'hidden';
  if (left || right) setText('brake-tag', left && right ? 'Air brakes' : left ? 'Left air brake' : 'Right air brake');
}

/** A distance in sim units as km on the HUD, on the same scale as the speedo (SPEED_DISPLAY km/h per unit/s). */
const formatDistance = (units) => `${(units * SPEED_DISPLAY / 3600).toFixed(1)} km`;

/** Makes text safe to put inside HTML (player names will come from other people over the network). */

function renderResults() {
  const sprint = isSprint(trackInfo);
  const rows = standings().map((pod, i) => {
    const total = pod.finished ? formatTime(pod.finishTime) : pod.dnf ? `Out: ${escapeHtml(pod.dnf)}` : 'Racing';
    const style = pod === localPod ? ' style="color:#ffcf8a"' : '';
    const third = sprint ? `Trap ${pod.trapSpeed == null ? '--' : Math.round(pod.trapSpeed * SPEED_DISPLAY)} km/h` : `Best ${formatTime(pod.bestLap)}`;
    const fourth = sprint ? `Top ${Math.round(pod.topSpeed * SPEED_DISPLAY)}`
      : pitLane ? `Stops ${pod.pitStops ?? 0} · Wrecks ${pod.crashCount}` : `Wrecks ${pod.crashCount}`;
    return `<tr${style}><td>${i + 1}. ${escapeHtml(pod.name)}${pod.title ? `<div class="title">${escapeHtml(pod.title)}</div>` : ''}</td><td>${total}</td><td>${third}</td><td>${fourth}</td></tr>`;
  }).join('');
  const table = $('results-table');
  if (table.dataset.last !== rows) { table.innerHTML = rows; table.dataset.last = rows; }
}
