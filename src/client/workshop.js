/**
 * Pod Workshop page: controls, views and animation around the Pod Factory.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PRESETS, clone, SPEC_SCHEMA, sanitizeSpec, sanitizeSavedPod, MY_POD_STORAGE_KEY, POD_CHOICE_KEY, WORKSHOP_CHOICE } from '../shared/podPresets.js';
import { PodFactory } from './podFactory.js';
import { VERSION, SPEED_DISPLAY } from '../shared/config.js';
import { podStats } from '../shared/podBuild.js';
import { SLOTS, PARTS, MAKERS, partIn, partStats, describeStats, rollQuality, newRollSeed, applyParts, TRIMS, TRIM_RANGE } from '../shared/parts.js';
import { garageSpec, fitItem, buyListing, sellItem, sellPrice, condWords, itemStats, itemName, isFreePart, SHOP_RESTOCK_RACES } from '../shared/garage.js';
import { canRace } from '../shared/career.js';
import { loadCareer, saveCareer, GARAGE_CHOICE, LOANER_CHOICE, GARAGE_POD_NAME, LOANER_NAME } from './careerStore.js';
import { TUNING_DEFAULTS } from '../shared/tuning.js';
import { music } from './music.js';

// The menu music carries on here from the main menu (music.js picks up where it was).
music.play('menu');
const musicButton = document.getElementById('btn-music');
musicButton.textContent = music.label();
musicButton.addEventListener('click', () => { music.cycleVolume(); musicButton.textContent = music.label(); });

document.querySelector('#panel .sub').textContent = `Prototype v${VERSION}`;

/* ===========================================================================
   3. SCENE
   =========================================================================== */

const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scene = new THREE.Scene();
const SKY = 0xe9c9a0;
scene.background = new THREE.Color(SKY);
scene.fog = new THREE.Fog(SKY, 120, 600);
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
sun.shadow.mapSize.set(2048, 2048);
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
 * Two modes. Free build: every part, presets, randomise; races as "Free build" and earns nothing.
 * My garage: only the parts you own (shared/garage.js); buy more in the junk shop with credits from
 * racing this pod. The look (trims, flap target, livery) is free in both.
 */
const MODE_KEY = 'pod-proto.workshop-mode';
// The main menu opens the workshop with ?mode=garage (Garage: Fit parts, Junk shop, with &shop=1) or ?mode=free.
const params = new URLSearchParams(location.search);
let mode = (() => {
  if (['garage', 'free'].includes(params.get('mode'))) return params.get('mode');
  try { return localStorage.getItem(MODE_KEY) === 'garage' ? 'garage' : 'free'; } catch { return 'free'; }
})();
let garage = loadCareer();
let freeSpec = clone(PRESETS['Redline Special']);   // the free build, kept while you look at the garage
let spec = mode === 'garage' ? garageSpec(garage) : freeSpec;
let mainPod = null;
let formation = [];            // other presets shown alongside in race view
let view = 'turntable';        // 'turntable' | 'race'
let afterburner = false;
let airBrakes = 0, airBrakesWanted = false;      // air brake petals shown open (Air brakes button), eased in and out
const HOVER = 1.6;

/* Stats from the pod's build (shared/podBuild.js), compared with the Redline Special. */
const STAT_GROUPS = [
  ['Handling', [['speed', 'Top speed'], ['accel', 'Acceleration'], ['turning', 'Turning'],
    ['stability', 'Stability'], ['grip', 'Grip'], ['toughness', 'Toughness'], ['armour', 'Armour']]],
  ['Engines and fuel', [['response', 'Spool-up'], ['cooling', 'Cooling'], ['reheat', 'Reheat push'],
    ['range', 'Reheat fuel']]],
  ['Heat', [['redLine', 'Red line'], ['durability', 'Hard wearing']]],
];
const STAT_RANGE = 0.3;        // a full half-bar is 30% better or worse than the reference

/** What each cooling flap system means for the driver (shared/flaps.js). */
const FLAP_SYSTEM_HELP = {
  auto: (t) => `Cooling flaps: Auto. A thermostat holds the engines near ${Math.round(t * 100)}% heat for you. Easy, but it reacts late, `
    + 'so it overshoots on afterburner, and it runs a little under its target. Higher target: faster, closer to the red line.',
  'normally open': () => 'Cooling flaps: Normally open. Cool and safe; hold F to close them for a heat-up burst, let go to cool off.',
  'normally closed': () => 'Cooling flaps: Normally closed. Hot and fast; hold F to open them and dump heat. Watch the gauge.',
};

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
  // The flap system changes how you drive the pod rather than its numbers, so it gets words, not a bar.
  const flaps = document.createElement('div');
  flaps.className = 'note';
  flaps.textContent = FLAP_SYSTEM_HELP[spec.flaps.system]?.(spec.flaps.target) ?? '';
  host.appendChild(flaps);
}


/** Each fitted part with what it gains and costs, against the stock part (shared/parts.js). */
function showPartTradeOffs(host) {
  const h = document.createElement('h3');
  h.textContent = 'Fitted parts';
  host.appendChild(h);
  for (const [slot, label] of SLOTS) {
    const part = partIn(spec, slot), seed = spec.rolls?.[slot], cond = spec.cond?.[slot] ?? 1;
    const { gains, costs } = describeStats(partStats(slot, part, seed, cond), TUNING_DEFAULTS.overstressHeat);
    const roll = rollQuality(part, seed);
    const row = document.createElement('div');
    row.className = 'part-stat';
    row.innerHTML = `<div><span class="slot">${label}</span> ${escapeHtml(part.name)} <span class="maker">${MAKERS[part.maker].short}</span></div>`
      + (cond < 1 ? `<div class="cond">${condWords({ cond })}: worn, so a little off its best</div>` : '')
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
const escapeHtml = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const fmtTrim = (v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`;

function rebuild() {
  showStats();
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
  document.getElementById('hint').textContent = view === 'turntable'
    ? 'Drag to orbit, scroll to zoom' : 'Race camera height (70 units), as in the game. Pods behind you are the other presets.';
  controls.enabled = view === 'turntable';
  if (view === 'turntable') {
    camera.position.set(14, 8, 14);
    controls.target.set(0, HOVER, 0);
    scene.fog.near = 120;
  } else {
    scene.fog.near = 260;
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
  const t = clock.elapsedTime;
  if (view === 'turntable') {
    mainPod.root.position.set(0, 0, 0);
    mainPod.root.rotation.y = 0;
    animatePod(mainPod, t, 0, 0);
    controls.update();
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

/**
 * Fits a part in a slot. Free build: any part, and a Backyard part rolls its stats once, now.
 * Garage: one of your own parts (id is the owned part's id), with the roll and condition it came with.
 */
function fitPart(slot, id) {
  if (mode === 'garage') {
    if (!fitItem(garage, slot, id)) return;
    saveCareer(garage);
    spec = garageSpec(garage);
    buildControls();
    queueRebuild();
    return;
  }
  spec.parts[slot] = id;
  if (PARTS[slot][id].roll) spec.rolls[slot] = newRollSeed();
  else delete spec.rolls[slot];
  spec = freeSpec = sanitizeSpec(spec);
  document.getElementById('preset').value = '';
  buildControls();
  queueRebuild();
}

function buildControls() {
  const host = document.getElementById('controls');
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
    select.dataset.slot = slot;
    if (mode === 'garage') {
      // Your own parts for this slot, with their condition (and the free "None", where there is one).
      if (garage.fitted[slot] === null) select.add(new Option('Empty: the part was scrapped', ''));
      for (const item of garage.items.filter((it) => it.slot === slot)) {
        const roll = rollQuality(PARTS[slot][item.part], item.roll);
        select.add(new Option(`${itemName(item)} (${condWords(item).toLowerCase()}${roll ? `, ${roll.word}` : ''})`, item.id));
      }
      if (isFreePart(slot, 'none')) select.add(new Option('None', 'none'));
      select.value = garage.fitted[slot] ?? '';
    } else {
      for (const [id, part] of Object.entries(PARTS[slot])) {
        select.add(new Option(`${part.name} · ${MAKERS[part.maker].short}${part.roll ? ' (rolled)' : ''}`, id));
      }
      select.value = spec.parts[slot];
    }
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
    if (path === 'flaps.target' && spec.flaps.system !== 'auto') continue;   // only the thermostat has a target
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
      if (mode === 'garage') {               // the garage pod keeps its look
        garage.look = clone({ trim: spec.trim, flaps: { target: spec.flaps.target }, livery: spec.livery });
        saveCareer(garage);
      } else document.getElementById('preset').value = '';
      queueRebuild();
    });
    host.appendChild(row);
  }
}
const clampInt = (v, lo, hi) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : lo);

function toast(text) {
  const el = document.getElementById('toast');
  el.textContent = text;
  el.style.opacity = 1;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => (el.style.opacity = 0), 1800);
}

function randomSpec() {
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const r = (a, b) => Math.round((a + Math.random() * (b - a)) * 100) / 100;
  const hue = () => `#${new THREE.Color().setHSL(Math.random(), r(0.35, 0.8), r(0.3, 0.55)).getHexString()}`;
  const parts = {}, rolls = {};
  for (const [slot] of SLOTS) {
    parts[slot] = pick(Object.keys(PARTS[slot]));
    if (PARTS[slot][parts[slot]].roll) rolls[slot] = newRollSeed();
  }
  return sanitizeSpec({
    parts, rolls,
    trim: Object.fromEntries(TRIMS.map(([key]) => [key, r(-TRIM_RANGE, TRIM_RANGE)])),
    flaps: { target: pick([0.5, 0.55, 0.6, 0.65, 0.7]) },
    livery: { base: hue(), accent: pick(['#f2e6d0', '#151210', '#e8c27a', '#f4f1ea']), trim: pick(['#1a1410', '#2a2a20', '#e8c27a']),
              pattern: pick(['plain', 'flames', 'stripes', 'checker', 'split']), number: Math.floor(Math.random() * 99) + 1,
              font: pick(['race', 'stencil']), metal: r(0.1, 0.85), wear: r(0, 0.8) },
  });
}

function loadSpec(next) {
  spec = freeSpec = sanitizeSpec(next);
  buildControls();
  rebuild();
}

const presetSelect = document.getElementById('preset');
presetSelect.add(new Option('(custom)', ''));
for (const name of Object.keys(PRESETS)) presetSelect.add(new Option(name, name));
presetSelect.value = 'Redline Special';
presetSelect.addEventListener('change', () => { if (presetSelect.value) loadSpec(PRESETS[presetSelect.value]); });

document.getElementById('btn-random').onclick = () => { presetSelect.value = ''; loadSpec(randomSpec()); };
document.getElementById('btn-copy').onclick = async () => {
  const json = JSON.stringify(spec, null, 2);
  try { await navigator.clipboard.writeText(json); toast('Pod spec copied'); }
  catch { console.log(json); toast('Clipboard blocked, spec logged to console'); }
};
document.getElementById('btn-paste').onclick = async () => {
  try {
    const parsed = JSON.parse(await navigator.clipboard.readText());
    if (!(parsed?.parts || parsed?.engine) || !parsed?.livery) throw new Error('not a pod spec');
    presetSelect.value = '';
    loadSpec(sanitizeSpec(parsed));             // missing or out-of-range fields fall back to safe values
    toast('Pod spec loaded');
  } catch { toast('Clipboard does not hold a valid pod spec'); }
};
/** The pod currently saved for the game, or the default. */
function readMyPod() {
  try { return sanitizeSavedPod(JSON.parse(localStorage.getItem(MY_POD_STORAGE_KEY) || 'null')); }
  catch { return sanitizeSavedPod(null); }
}
/** Which pod the game races: the garage pod, the free build or a preset. */
function showMyPod() {
  let choice = WORKSHOP_CHOICE;
  try { choice = localStorage.getItem(POD_CHOICE_KEY) ?? WORKSHOP_CHOICE; } catch { /* storage blocked */ }
  document.getElementById('my-pod').textContent = choice === GARAGE_CHOICE ? GARAGE_POD_NAME : choice === LOANER_CHOICE ? LOANER_NAME
    : PRESETS[choice] ? choice : `Free build (${readMyPod().name})`;
}
showMyPod();

document.getElementById('btn-mine').onclick = () => {
  if (mode === 'garage') {
    if (!canRace(garage)) { toast('Your pod has an empty slot: fit a part, or buy a replacement on the Garage page'); return; }
    try {
      if (!saveCareer(garage)) throw new Error('storage');
      localStorage.setItem(POD_CHOICE_KEY, GARAGE_CHOICE);   // the game races the garage pod next, solo and LAN
      showMyPod();
      toast('Saved. Career races use your garage pod; picked for the LAN lobby too');
    } catch { toast('Could not save: browser storage is blocked'); }
    return;
  }
  const name = presetSelect.value || 'Custom';
  try {
    localStorage.setItem(MY_POD_STORAGE_KEY, JSON.stringify({ name, spec: sanitizeSpec(spec) }));
    localStorage.setItem(POD_CHOICE_KEY, WORKSHOP_CHOICE);   // the game races this pod next, solo and LAN
    showMyPod();
    toast('Picked: this free build races next (earns no credits)');
  } catch { toast('Could not save: browser storage is blocked'); }
};
document.getElementById('btn-load-mine').onclick = () => {
  const mine = readMyPod();
  presetSelect.value = PRESETS[mine.name] ? mine.name : '';
  loadSpec(mine.spec);
  toast(`Loaded ${mine.name}`);
};
/* ===========================================================================
   6. GARAGE AND JUNK SHOP
   =========================================================================== */

function setMode(next) {
  mode = next;
  try { localStorage.setItem(MODE_KEY, mode); } catch { /* storage blocked */ }
  document.body.classList.toggle('garage', mode === 'garage');
  document.getElementById('btn-mode-free').classList.toggle('on', mode === 'free');
  document.getElementById('btn-mode-garage').classList.toggle('on', mode === 'garage');
  if (mode === 'garage') { garage = loadCareer(); spec = garageSpec(garage); } else spec = freeSpec;
  if (mode !== 'garage') showShop(false);
  // Title and the way back follow the mode: the Garage returns to the menu's Garage page.
  document.getElementById('workshop-title').textContent = mode === 'garage' ? 'Garage' : 'Free build workshop';
  document.getElementById('workshop-sub').textContent = mode === 'garage' ? 'Fit the parts you own. Racing this pod earns credits'
    : 'Every part, no money. Free builds earn nothing';
  document.getElementById('btn-back').href = mode === 'garage' ? '/?menu=garage' : '/';
  document.title = mode === 'garage' ? 'Garage' : 'Free build workshop';
  showCredits();
  buildControls();
  rebuild();
}

const showCredits = () => { document.getElementById('credits').textContent = `${garage.credits} cr`; };

function showShop(show = true) {
  document.getElementById('shop-panel').classList.toggle('show', show);
  document.getElementById('btn-shop').classList.toggle('on', show);
  if (show) renderShop();
}

/** One shop row: the part, its maker and condition, what it gains and costs, and a button. */
function listingHtml(item, price, action, label, enabled) {
  const part = PARTS[item.slot][item.part];
  const slotLabel = SLOTS.find(([k]) => k === item.slot)[1];
  const { gains, costs } = describeStats(itemStats(item), TUNING_DEFAULTS.overstressHeat);
  const roll = rollQuality(part, item.roll);
  return `<div class="listing"><div><span class="name">${escapeHtml(part.name)}</span> <span class="maker">${MAKERS[part.maker].short}</span>
      <span class="slot">${slotLabel}</span></div>
    <button data-${action}="${item.id}"${enabled ? '' : ' disabled'}>${label} ${price} cr</button>
    <div><span class="cond${item.cond >= 1 && !item.used ? ' new' : ''}">${condWords(item)}</span>${roll ? ` <span class="roll">· rolled ${roll.word}</span>` : ''}
      ${gains.length ? `<div class="gain">${gains.join(', ')}</div>` : ''}${costs.length ? `<div class="cost">${costs.join(', ')}</div>` : ''}
      ${!gains.length && !costs.length ? '<div class="slot">Baseline</div>' : ''}</div></div>`;
}

function renderShop() {
  const host = document.getElementById('shop');
  const n = garage.shop.racesLeft;
  const stock = garage.shop.stock;
  const spare = garage.items.filter((it) => garage.fitted[it.slot] !== it.id);
  host.innerHTML = `<div class="note">You have <b style="color:#fff2dc">${garage.credits} cr</b>. A rotating mix from every maker, mostly used:
      worn parts are cheaper but a little off their best. Backyard parts keep the roll you see. New stock every
      ${SHOP_RESTOCK_RACES} races in your garage pod; next in ${n} race${n === 1 ? '' : 's'}.</div>`
    + '<h3>For sale</h3>'
    + (stock.length ? stock.map((l) => listingHtml(l, l.price, 'buy', 'Buy', l.price <= garage.credits)).join('')
      : '<div class="note">Sold out. Race to restock.</div>')
    + '<h3>Your spare parts</h3>'
    + (spare.length ? spare.map((it) => listingHtml(it, sellPrice(it), 'sell', 'Sell', true)).join('')
      : '<div class="note">Nothing spare: every part you own is fitted.</div>');
}

document.getElementById('shop').addEventListener('click', (e) => {
  const button = e.target.closest('button');
  if (!button) return;
  const result = button.dataset.buy ? buyListing(garage, button.dataset.buy) : sellItem(garage, button.dataset.sell);
  if (result.ok) saveCareer(garage);
  toast(result.ok && result.item ? `${result.text}. Fit it from the parts list` : result.text);
  showCredits();
  renderShop();
  buildControls();
});
document.getElementById('btn-shop').onclick = () => showShop(!document.getElementById('shop-panel').classList.contains('show'));
document.getElementById('btn-shop-close').onclick = () => showShop(false);
document.getElementById('btn-mode-free').onclick = () => setMode('free');
document.getElementById('btn-mode-garage').onclick = () => setMode('garage');
// Credits earned in the game (another tab) show up when you come back to this one.
addEventListener('focus', () => {
  if (mode !== 'garage') return;
  garage = loadCareer();
  showCredits();
  if (document.getElementById('shop-panel').classList.contains('show')) renderShop();
});

document.getElementById('btn-turntable').onclick = () => setView('turntable');
document.getElementById('btn-race').onclick = () => setView('race');
document.getElementById('btn-ab').onclick = (e) => { afterburner = !afterburner; e.target.classList.toggle('on', afterburner); };
document.getElementById('btn-brakes').onclick = (e) => { airBrakesWanted = !airBrakesWanted; e.target.classList.toggle('on', airBrakesWanted); };
document.getElementById('btn-spin').onclick = (e) => { controls.autoRotate = !controls.autoRotate; e.target.classList.toggle('on', controls.autoRotate); };

onResize();
setMode(mode);
if (mode === 'garage' && params.get('shop')) showShop(true);
history.replaceState(null, '', location.pathname);   // a reload keeps the mode (saved) but not the shop
setView('turntable');
frame();

// Developer hook, e.g. __workshop.load('Bluebird') or __workshop.view('race').
window.__workshop = { load: (name) => loadSpec(PRESETS[name]), view: setView, spec: () => spec, mode: setMode, shop: showShop,
  garage: () => garage,
  afterburner: (on) => { afterburner = on; }, airBrakes: (on) => { airBrakesWanted = on; } };
