/**
 * Pod Workshop page: controls, views and animation around the Pod Factory.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PRESETS, clone, SPEC_SCHEMA, sanitizeSpec, sanitizeSavedPod, MY_POD_STORAGE_KEY, POD_CHOICE_KEY, WORKSHOP_CHOICE } from '../shared/podPresets.js';
import { FRAMES } from '../shared/tryOuts.js';
import { frameOptions } from './lobby.js';
import { PodFactory } from './podFactory.js';
import { VERSION, SPEED_DISPLAY } from '../shared/config.js';
import { podStats, STAT_GROUPS, STAT_RANGE } from '../shared/podBuild.js';
import { SLOTS, PARTS, MAKERS, partIn, partStats, describeStats, rollQuality, newRollSeed, applyParts, TRIMS, TRIM_RANGE } from '../shared/parts.js';
import { withShape } from '../shared/shapes.js';
import { GARAGE_CHOICE, LOANER_CHOICE, GARAGE_POD_NAME, LOANER_NAME } from './careerStore.js';
import { TUNING_DEFAULTS } from '../shared/tuning.js';
import { music } from './music.js';
import { $, escapeHtml, focused } from './dom.js';
import { workshopPad } from './workshopPad.js';
import { storage } from './storage.js';
import { pixelRatio, quality } from './quality.js';

// The menu music carries on here from the main menu (music.js picks up where it was).
music.play('menu');
const musicButton = document.getElementById('btn-music');
musicButton.textContent = music.label();
musicButton.addEventListener('click', () => { music.cycleVolume(); musicButton.textContent = music.label(); });

document.getElementById('workshop-version').textContent = `Prototype v${VERSION}`;

/* ===========================================================================
   3. SCENE
   =========================================================================== */

const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(pixelRatio());
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scene = new THREE.Scene();
const SKY = 0xe9c9a0;
scene.background = new THREE.Color(SKY);
const fog = scene.fog = new THREE.Fog(SKY, 120, 600);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;   // reflections for metal and chrome

const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 2000);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.autoRotate = true;
controls.autoRotateSpeed = 1.2;
controls.minDistance = 6;
controls.maxDistance = 60;

scene.add(new THREE.HemisphereLight(0xfff1dc, 0x9a6a40, 0.7));
const sun = new THREE.DirectionalLight(0xffe2b8, 2.2);
sun.position.set(30, 60, 20);
sun.castShadow = true;
sun.shadow.mapSize.setScalar(quality().shadow);
Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 200 });
sun.shadow.bias = -0.0005;
scene.add(sun);

// Ground: plain sand for close-ups, scrolling track texture for the race view.
function speckle(base, dots) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = base;
  g.fillRect(0, 0, 256, 256);
  for (const [color, count, r] of dots) {
    g.fillStyle = color;
    for (let i = 0; i < count; i++) {
      g.globalAlpha = 0.15 + Math.random() * 0.35;
      g.beginPath(); g.arc(Math.random() * 256, Math.random() * 256, 0.5 + Math.random() * r, 0, Math.PI * 2); g.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const groundTex = speckle('#b48a60', [['#7d5a3a', 700, 1.4], ['#d7b48a', 400, 1.1]]);
groundTex.repeat.set(60, 60);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(1000, 1000).rotateX(-Math.PI / 2),
  new THREE.MeshStandardMaterial({ map: groundTex, roughness: 1 }));
ground.receiveShadow = true;
scene.add(ground);

/* ===========================================================================
   4. WORKSHOP STATE, VIEWS AND ANIMATION
   =========================================================================== */

/*
 * Free build: every part, presets, randomise. Races as "Free build" and earns nothing. The pod you own is
 * built in the career's hangar (hangar.js), from the parts you have.
 */
let spec = clone(PRESETS['Redline Special']);
let mainPod = null;
let formation = [];            // other presets shown alongside in race view
let view = 'turntable';        // 'turntable' | 'race'
let afterburner = false;
let airBrakes = 0, airBrakesWanted = false;      // air brake petals shown open (Air brakes button), eased in and out
let vents = 0, ventsWanted = false, coreHeat = 0;   // cooling vents (Cooling vents button), and the heat behind them: it builds up shut and goes open
const HOVER = 1.6;

/** Stats from the pod's build (shared/podBuild.js), compared with the Redline Special. */
function showStats() {
  const st = podStats(spec, 1);
  const host = document.getElementById('stats');
  host.innerHTML = '';
  for (const [title, bars] of STAT_GROUPS) {
    const h = document.createElement('h3');
    h.textContent = title;
    host.appendChild(h);
    for (const [key, label] of bars) {
      const v = st[key];
      const offset = Math.max(-1, Math.min(1, (v - 1) / STAT_RANGE)) * 50;     // % of the bar from the middle
      const row = document.createElement('div');
      row.className = 'stat';
      const pct = Math.round((v - 1) * 100);
      // The red line reads as the heat itself (where the engines start to wear), the rest as a change.
      const text = key === 'redLine' ? `${Math.round(st.redLineHeat * 100)}%` : `${pct > 0 ? '+' : ''}${pct}%`;
      row.innerHTML = `<label>${label}</label><div class="bar"><div class="fill${offset < 0 ? ' down' : ''}"
        style="left:${Math.min(50, 50 + offset)}%;width:${Math.abs(offset)}%"></div><div class="tick"></div></div>
        <span class="val">${text}</span>`;
      host.appendChild(row);
    }
  }
  const note = document.createElement('div');
  note.className = 'note';
  note.textContent = `About ${Math.round(st.topSpeed * SPEED_DISPLAY)} km/h flat out without afterburner. `
    + 'Compared with the Redline Special (stock parts). Acceleration and turning are with a full tank. '
    + 'Hard wearing: how slowly the engines wear once past the red line.';
  host.appendChild(note);
  showPartTradeOffs(host);
}


/** Each fitted part with what it gains and costs, against the stock part (shared/parts.js). */
function showPartTradeOffs(host) {
  const h = document.createElement('h3');
  h.textContent = 'Fitted parts';
  host.appendChild(h);
  for (const [slot, label] of SLOTS) {
    const part = partIn(spec, slot), seed = spec.rolls?.[slot];
    const { gains, costs } = describeStats(withShape(slot, spec.parts[slot], partStats(slot, part, seed)), TUNING_DEFAULTS.overstressHeat, TUNING_DEFAULTS.flapTopHeat);
    const roll = rollQuality(part, seed);
    const row = document.createElement('div');
    row.className = 'part-stat';
    row.dataset.slot = slot;
    row.innerHTML = `<div><span class="slot">${label}</span> ${escapeHtml(part.name)} <span class="maker">${MAKERS[part.maker].short}</span></div>`
      + (roll ? `<div class="roll">Rolled ${roll.word} (#${seed})</div>` : '')
      + (gains.length ? `<div class="gain">Gains: ${gains.join(', ')}</div>` : '')
      + (costs.length ? `<div class="cost">Costs: ${costs.join(', ')}</div>` : '')
      + (!gains.length && !costs.length ? '<div class="even">Baseline</div>' : '');
    host.appendChild(row);
  }
  const trims = TRIMS.filter(([key]) => spec.trim?.[key]).map(([key, label]) => `${label} ${fmtTrim(spec.trim[key])}`);
  if (trims.length) {
    const t = document.createElement('div');
    t.className = 'note';
    t.textContent = `Trim: ${trims.join(', ')}.`;
    host.appendChild(t);
  }
}
const showSlot = (slot) => $('stats').querySelector(`[data-slot="${slot}"]`)?.scrollIntoView({ block: 'nearest' });
const fmtTrim = (v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`;

function rebuild() {
  showStats();
  if (SLOTS.some(([slot]) => slot === focused()?.dataset?.key)) showSlot(focused().dataset.key);
  if (mainPod) { scene.remove(mainPod.root); mainPod.dispose(); }
  mainPod = PodFactory.buildPod(spec);
  scene.add(mainPod.root);
  rebuildFormation();
}

function rebuildFormation() {
  for (const p of formation) { scene.remove(p.root); p.dispose(); }
  formation = [];
  if (view !== 'race') return;
  const others = Object.entries(PRESETS).filter(([, s]) => JSON.stringify(s) !== JSON.stringify(spec)).slice(0, 3);
  const slots = [[-12, -10], [-12, 10], [-24, 0]];
  others.forEach(([, s], i) => {
    const pod = PodFactory.buildPod(s);
    pod.slot = slots[i];
    scene.add(pod.root);
    formation.push(pod);
  });
}

function setView(next) {
  view = next;
  document.getElementById('btn-turntable').classList.toggle('on', view === 'turntable');
  document.getElementById('btn-race').classList.toggle('on', view === 'race');
  document.getElementById('hint-view').textContent = view === 'turntable'
    ? 'Drag to orbit, scroll to zoom.' : 'Race camera height (70 units), as in the game. Frames behind you are the other presets.';
  controls.enabled = view === 'turntable';
  if (view === 'turntable') {
    camera.position.set(14, 8, 14);
    controls.target.set(0, HOVER, 0);
    fog.near = 120;
  } else {
    fog.near = 260;
  }
  rebuildFormation();
}

/** Bob, exhaust flicker and afterburner plume, the same way the game animates pods. */
function animatePod(pod, t, phase, bank) {
  pod.engines.forEach((e, i) => {
    e.group.position.y = HOVER + 0.22 * Math.sin(t * (5.1 - i * 0.4) + phase + i * 1.3);
    e.exhaust.scale.setScalar(0.9 + Math.random() * 0.15);
    e.flame.visible = afterburner;
    if (afterburner) e.flame.scale.set(0.85 + Math.random() * 0.3, 1, 1);
    for (const hinge of e.airBrakes) hinge.rotation.z = -airBrakes * PodFactory.AIR_BRAKE_SWING;
    e.vents?.set(vents, coreHeat);
  });
  pod.cockpit.position.y = HOVER * 0.8 + 0.14 * Math.sin(t * 3.3 + phase + 2);
  pod.body.rotation.x = bank;
  pod.updateLinks();
}

const clock = new THREE.Clock();
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, clock.getDelta());
  airBrakes += ((airBrakesWanted ? 1 : 0) - airBrakes) * (1 - Math.exp(-8 * dt));
  vents += ((ventsWanted ? 1 : 0) - vents) * (1 - Math.exp(-7 * dt));
  coreHeat += ((ventsWanted ? 0.3 : 0.95) - coreHeat) * (1 - Math.exp(-(ventsWanted ? 0.3 : 1.2) * dt));
  // The pod holds still under the turntable's own spin while you turn it yourself.
  const turning = workshopPad(dt, camera, controls.target, view === 'turntable', controls), spin = controls.autoRotate;
  const t = clock.elapsedTime;
  if (view === 'turntable') {
    mainPod.root.position.set(0, 0, 0);
    mainPod.root.rotation.y = 0;
    animatePod(mainPod, t, 0, 0);
    controls.autoRotate = spin && !turning;
    controls.update();
    controls.autoRotate = spin;
  } else {
    // Pods race "up" the screen; the ground scrolls underneath to fake speed.
    const sway = Math.sin(t * 0.7) * 0.25;
    mainPod.root.position.set(0, 0, Math.sin(t * 0.5) * 4);
    mainPod.root.rotation.y = Math.PI / 2 - sway * 0.3;
    animatePod(mainPod, t, 0, sway * 0.4);
    for (const [i, pod] of formation.entries()) {
      pod.root.position.set(pod.slot[1], 0, -pod.slot[0] + Math.sin(t * 0.6 + i) * 2);
      pod.root.rotation.y = Math.PI / 2;
      animatePod(pod, t, i * 2, 0);
    }
    groundTex.offset.y += dt * 1.6;
    camera.position.set(0, 70, 27);
    camera.lookAt(0, 0, 6);
  }
  renderer.render(scene, camera);
}

function onResize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', onResize);

/* ===========================================================================
   5. CONTROLS PANEL
   Built from a list, like the game's tuning panel.
   =========================================================================== */

const CONTROLS = SPEC_SCHEMA;   // shared with the game, see shared/podPresets.js

const getPath = (obj, path) => path.split('.').reduce((o, k) => o[k], obj);
function setPath(obj, path, value) {
  const keys = path.split('.');
  const last = keys.pop();
  keys.reduce((o, k) => o[k], obj)[last] = value;
}

let rebuildQueued = false;
function queueRebuild() {
  if (rebuildQueued) return;
  rebuildQueued = true;
  requestAnimationFrame(() => { rebuildQueued = false; rebuild(); });
}

/** Fits any part in a slot. A Backyard part rolls its stats once, now. */
function fitPart(slot, id) {
  spec.parts[slot] = id;
  if (slot === 'hull') delete spec.kit;            // another cockpit, so no longer drawn as the machine it was
  if (PARTS[slot][id].roll) spec.rolls[slot] = newRollSeed();
  else delete spec.rolls[slot];
  spec = sanitizeSpec(spec);
  $('preset').value = '';
  buildControls();
  queueRebuild();
}

function buildControls() {
  const host = document.getElementById('controls');
  const at = host.contains(focused()) ? focused().dataset.key : null;       // stays on the same setting, made anew
  host.innerHTML = '';
  const heading = (text) => {
    const h = document.createElement('h3');
    h.textContent = text;
    host.appendChild(h);
  };

  // Parts: one per slot, each from a maker. The stats panel shows what each one gains and costs.
  heading('Parts');
  for (const [slot, label] of SLOTS) {
    const row = document.createElement('div');
    row.className = 'part';
    const select = document.createElement('select');
    select.dataset.key = slot;
    // The gains and costs of the part you are on, in view over in the stats.
    select.addEventListener('focus', () => showSlot(slot));
    for (const [id, part] of Object.entries(PARTS[slot])) {
      if (id === 'legend') continue;                  // a legendary pod's own, and nothing without one
      select.add(new Option(`${part.name} · ${MAKERS[part.maker].short}${part.roll ? ' (rolled)' : ''}`, id));
    }
    select.value = spec.parts[slot];
    select.addEventListener('change', () => fitPart(slot, select.value));
    const labelEl = document.createElement('label');
    labelEl.textContent = label;
    const blurb = document.createElement('div');
    blurb.className = 'blurb';
    blurb.textContent = partIn(spec, slot).blurb;
    row.append(labelEl, select, blurb);
    host.appendChild(row);
  }

  let group = '';
  for (const [g, path, label, type, opts] of CONTROLS) {
    if (g !== group) { group = g; heading(g); }
    const row = document.createElement('div');
    row.className = 'row';
    const value = getPath(spec, path);
    const isTrim = path.startsWith('trim.');
    let input;
    if (type === 'range') {
      input = Object.assign(document.createElement('input'), { type: 'range', min: opts[0], max: opts[1], step: opts[2], value });
    } else if (type === 'select') {
      input = document.createElement('select');
      for (const o of opts) input.add(new Option(o, o));
      input.value = value;
    } else if (type === 'color') {
      input = Object.assign(document.createElement('input'), { type: 'color', value });
    } else {
      input = Object.assign(document.createElement('input'), { type: 'number', min: opts[0], max: opts[1], value });
    }
    input.dataset.key = path;
    const val = document.createElement('span');
    val.className = 'val';
    const show = (v) => { val.textContent = isTrim ? fmtTrim(v) : Number(v).toFixed(2); };
    if (type === 'range') show(value);
    const labelEl = document.createElement('label');
    labelEl.textContent = label;
    if (isTrim) labelEl.title = TRIMS.find(([k]) => `trim.${k}` === path)[2];
    row.append(labelEl, input, val);
    input.addEventListener('input', () => {
      let v = input.value;
      if (type === 'range') { v = parseFloat(v); show(v); }
      if (type === 'number') v = clampInt(parseInt(v, 10), opts[0], opts[1]);
      setPath(spec, path, v);
      applyParts(spec);                      // trims change the model (fin size, rigging length)
      $('preset').value = '';
      queueRebuild();
    });
    host.appendChild(row);
  }
  if (at) /** @type {any} */ (host.querySelector(`[data-key="${at}"]`))?.focus();
}
const clampInt = (v, lo, hi) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : lo);

let toastTimer;
function toast(text) {
  const el = document.getElementById('toast');
  el.textContent = text;
  el.style.opacity = '1';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.style.opacity = '0'; }, 1800);
}

function randomSpec() {
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const r = (a, b) => Math.round((a + Math.random() * (b - a)) * 100) / 100;
  const hue = () => `#${new THREE.Color().setHSL(Math.random(), r(0.35, 0.8), r(0.3, 0.55)).getHexString()}`;
  const parts = {}, rolls = {};
  for (const [slot] of SLOTS) {
    parts[slot] = pick(Object.keys(PARTS[slot]).filter((id) => id !== 'legend'));
    if (PARTS[slot][parts[slot]].roll) rolls[slot] = newRollSeed();
  }
  return sanitizeSpec({
    parts, rolls,
    trim: Object.fromEntries(TRIMS.map(([key]) => [key, r(-TRIM_RANGE, TRIM_RANGE)])),
    livery: { base: hue(), accent: pick(['#f2e6d0', '#151210', '#e8c27a', '#f4f1ea']), trim: pick(['#1a1410', '#2a2a20', '#e8c27a']),
              pattern: pick(['plain', 'flames', 'stripes', 'checker', 'split']), number: Math.floor(Math.random() * 99) + 1,
              font: pick(['race', 'stencil']), metal: r(0.1, 0.85), wear: r(0, 0.8) },
  });
}

function loadSpec(next) {
  spec = sanitizeSpec(next);
  buildControls();
  rebuild();
}

const presetSelect = $('preset');
presetSelect.add(new Option('(custom)', ''));
presetSelect.insertAdjacentHTML('beforeend', frameOptions());
presetSelect.value = 'Redline Special';
presetSelect.addEventListener('change', () => { if (presetSelect.value) loadSpec(FRAMES[presetSelect.value]); });

document.getElementById('btn-random').onclick = () => { presetSelect.value = ''; loadSpec(randomSpec()); };
document.getElementById('btn-copy').onclick = async () => {
  const json = JSON.stringify(spec, null, 2);
  try { await navigator.clipboard.writeText(json); toast('Frame spec copied'); }
  catch { console.log(json); toast('Clipboard blocked, spec logged to console'); }
};
document.getElementById('btn-paste').onclick = async () => {
  try {
    const parsed = JSON.parse(await navigator.clipboard.readText());
    if (!(parsed?.parts || parsed?.engine) || !parsed?.livery) throw new Error('not a frame spec');
    presetSelect.value = '';
    loadSpec(sanitizeSpec(parsed));             // missing or out-of-range fields fall back to safe values
    toast('Frame spec loaded');
  } catch { toast('Clipboard does not hold a valid frame spec'); }
};
/** The pod currently saved for the game, or the default. */
function readMyPod() {
  try { return sanitizeSavedPod(JSON.parse(storage.getItem(MY_POD_STORAGE_KEY) || 'null')); }
  catch { return sanitizeSavedPod(null); }
}
/** Which pod the game races: the garage pod, the free build or a preset. */
function showMyPod() {
  let choice = WORKSHOP_CHOICE;
  try { choice = storage.getItem(POD_CHOICE_KEY) ?? WORKSHOP_CHOICE; } catch { /* storage blocked */ }
  document.getElementById('my-pod').textContent = choice === GARAGE_CHOICE ? GARAGE_POD_NAME : choice === LOANER_CHOICE ? LOANER_NAME
    : FRAMES[choice] ? choice : `Free build (${readMyPod().name})`;
}
showMyPod();

document.getElementById('btn-mine').onclick = () => {
  const name = presetSelect.value || 'Custom';
  try {
    storage.setItem(MY_POD_STORAGE_KEY, JSON.stringify({ name, spec: sanitizeSpec(spec) }));
    storage.setItem(POD_CHOICE_KEY, WORKSHOP_CHOICE);   // the game races this pod next, solo and LAN
    showMyPod();
    toast('Picked: this free build races next (earns no credits)');
  } catch { toast('Could not save: browser storage is blocked'); }
};
document.getElementById('btn-load-mine').onclick = () => {
  const mine = readMyPod();
  presetSelect.value = FRAMES[mine.name] ? mine.name : '';
  loadSpec(mine.spec);
  toast(`Loaded ${mine.name}`);
};
document.getElementById('btn-turntable').onclick = () => setView('turntable');
document.getElementById('btn-race').onclick = () => setView('race');
document.getElementById('btn-ab').onclick = (e) => { afterburner = !afterburner; /** @type {any} */ (e.target).classList.toggle('on', afterburner); };
document.getElementById('btn-brakes').onclick = (e) => { airBrakesWanted = !airBrakesWanted; /** @type {any} */ (e.target).classList.toggle('on', airBrakesWanted); };
document.getElementById('btn-vents').onclick = (e) => { ventsWanted = !ventsWanted; /** @type {any} */ (e.target).classList.toggle('on', ventsWanted); };
document.getElementById('btn-spin').onclick = (e) => { controls.autoRotate = !controls.autoRotate; /** @type {any} */ (e.target).classList.toggle('on', controls.autoRotate); };

onResize();
buildControls();
rebuild();
setView('turntable');
frame();

// Developer hook, e.g. __workshop.load('Bluebird') or __workshop.view('race').
/** @type {any} */ (window).__workshop = { load: (name) => loadSpec(FRAMES[name]), view: setView, spec: () => spec, eye: () => camera.position.toArray(),
  afterburner: (on) => { afterburner = on; }, airBrakes: (on) => { airBrakesWanted = on; }, vents: (on) => { ventsWanted = on; } };
