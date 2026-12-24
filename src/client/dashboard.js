/**
 * The cockpit's dashboard: real instruments that show, in the cockpit view, what the race display on the page
 * shows of the pod in the other views. The map, the lap, the places and the times stay on the page. Left to right:
 *
 *   lit tiles, left engine, speed, right engine, fuel
 *
 * with a rev counter for each engine up on the cowl and warnings in a strip over the speedometer. The thrust
 * levers stand in the cockpit at either end, with your hands on them (cockpitHands.js). The cockpit's own
 * damage is in the window: it cracks (windowCracks.js). What it all shows comes from the pod and from what
 * hud.js has already worked out.
 *
 * What it is made of, the colours of the faces and the frame round the window are the maker's (cockpitTrim.js).
 *
 * It is built around the driver's eye: x is right, y up, -z ahead. The panel stands PANEL_Z ahead. Dials have
 * a drawn face and a needle that turns. Faces are only drawn again when what is on them changes.
 */
import * as THREE from 'three';
import { scene, camera } from './scene.js';
import { hudState, hudText } from './hud.js';
import { SPEED_DISPLAY } from '../shared/config.js';
import { redLineOf } from '../shared/podBuild.js';
import { wreckSpeed } from '../shared/damage.js';
import { tankLevel } from '../shared/fuelTanks.js';
import { waterCapacity } from '../shared/water.js';
import { clamp } from '../shared/utils.js';
import { drawEngine, engineNumbers, engineReading, readingKey } from './engineGauge.js';
import { controls, moveHands, wearGloves } from './cockpitHands.js';
import { audio } from './audio.js';
import { PANEL_Z, cowlPoint, trimOf, trimStyle, buildTrim, panelFace } from './cockpitTrim.js';
import { windowPane, crackWindow, isOpen } from './windowCracks.js';

const HOT = '#ff5a36';
const FULL_ASPECT = 1.6;        // windows narrower than this get a smaller dashboard, so both hands stay in view
const PANEL_FOOT = -0.63;        // the bottom of the window at the panel, which shrinking keeps in place
const SWEEP = 2.3;               // a dial's needle turns this far (radians) either side of straight up
const TOP_SPEED = 1200;          // km/h at the end of the speedometer
const PX = 1400;                 // canvas pixels per unit of panel

/** The whole dashboard, placed at the eye by cockpitView.js. Its parts sit in `body`, which fits it to the window. */
export const dash = new THREE.Group();
dash.visible = false;
scene.add(dash);
const body = new THREE.Group();
/** What is round the window. Unlike the dashboard it is always as wide as the view. */
const frame = new THREE.Group();
dash.add(body, frame, windowPane);
const FRAME_ASPECT = 16 / 9;     // the shape of window it is drawn for

/** The trim, whoever's cockpit this is (cockpitTrim.js), and the colours the faces are drawn in. */
let style = trimStyle('stock'), tone = style.tone, wearing = '';
/** Every drawn face, so that they can all be drawn again. */
const faces = [];

const paint = new THREE.MeshStandardMaterial({ metalness: 0.3, roughness: 0.55, side: THREE.DoubleSide });
const BARE_PANEL = { color: 0x3a3129, emissive: 0x2a2119 };
const panelMetal = new THREE.MeshStandardMaterial({ ...BARE_PANEL, metalness: 0.3, roughness: 0.75 });
const padding = new THREE.MeshStandardMaterial({ color: 0x1b1612, roughness: 0.9 });
const bezel = new THREE.MeshStandardMaterial({ color: 0x9a9184, emissive: 0x1c1916, metalness: 0.7, roughness: 0.4 });
const needles = [];               // the hands of the dials: the trim says what colour
const glow = (color) => new THREE.MeshBasicMaterial({ color, fog: false, toneMapped: false });

/** Adds a mesh to a group at x, y, and z in front of the panel. */
function put(group, geometry, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  group.add(mesh);
  return mesh;
}

/* ---------- The panel ---------- */

{
  const cowl = new THREE.PlaneGeometry(1, 1, 32, 6), at = cowl.attributes.position, p = new THREE.Vector3();
  for (let i = 0; i < at.count; i++) { cowlPoint(at.getX(i) * 2, at.getY(i) + 0.5, p); at.setXYZ(i, p.x, p.y, p.z); }
  cowl.computeVertexNormals();
  const edge = Array.from({ length: 33 }, (_, i) => cowlPoint(i / 16 - 1, 0, new THREE.Vector3()));
  const outline = new THREE.Shape([...edge.map((q) => new THREE.Vector2(q.x, q.y)), new THREE.Vector2(1.45, -2.5), new THREE.Vector2(-1.45, -2.5)]);
  put(body, cowl, paint);
  put(body, new THREE.ShapeGeometry(outline), panelMetal, 0, 0, PANEL_Z);
  put(body, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edge), 64, 0.02, 8), padding);
}

/** Everything on the panel is placed from here: z 0 is its surface. */
const panel = new THREE.Group();
panel.position.z = PANEL_Z;
body.add(panel, controls);

/* ---------- Instruments ---------- */

/**
 * A drawn surface w by h units. draw(g, w, h) works in canvas pixels, and only runs when the key passed to
 * show() is a new one.
 */
function surface(group, w, h, draw, { round = false, z = 0.004, x = 0, y = 0, back = '' } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * PX); canvas.height = Math.round(h * PX);
  const g = canvas.getContext('2d'), texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({ map: texture, fog: false, toneMapped: false });
  put(group, round ? new THREE.CircleGeometry(w / 2, 40) : new THREE.PlaneGeometry(w, h), material, x, y, z);
  let shown = null;
  faces.push(() => { shown = null; });
  return (key, ...what) => {
    if (key === shown) return;
    shown = key;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = back || tone.face;
    g.fillRect(0, 0, canvas.width, canvas.height);
    draw(g, canvas.width, canvas.height, ...what);
    texture.needsUpdate = true;
  };
}

function write(g, text, x, y, size, color = tone.ink, align = 'center') {
  g.fillStyle = color;
  g.font = `bold ${size}px Consolas, Menlo, monospace`;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillText(text, x, y);
}

const angleOf = (value) => (2 * clamp(value, 0, 1) - 1) * SWEEP;

/** Ticks round a dial's face, and coloured arcs: [from, to, colour], as shares of the scale. */
function drawScale(g, size, ticks, longEvery, arcs = []) {
  const c = size / 2, r = c * 0.93;
  g.save();
  g.translate(c, c);
  for (const [from, to, color] of arcs) {
    g.strokeStyle = color;
    g.lineWidth = r * 0.12;
    g.beginPath();
    g.arc(0, 0, r * 0.94, angleOf(from) - Math.PI / 2, angleOf(to) - Math.PI / 2);
    g.stroke();
  }
  for (let i = 0; i <= ticks; i++) {
    const long = i % longEvery === 0;
    g.save();
    g.rotate(angleOf(i / ticks));
    g.fillStyle = tone.ink;
    g.fillRect(-size * (long ? 0.011 : 0.006), -r, size * (long ? 0.022 : 0.012), r * (long ? 0.2 : 0.12));
    g.restore();
  }
  g.restore();
}

/** A round dial: a metal rim, a face (see surface) and a needle. turn(0 to 1) moves the needle. */
function dial(group, x, y, radius, draw) {
  const at = new THREE.Group();
  at.position.set(x, y, 0);
  group.add(at);
  put(at, new THREE.TorusGeometry(radius, radius * 0.07 + 0.002, 8, 40), bezel, 0, 0, 0.004);
  const face = surface(at, radius * 2, radius * 2, (g, size, _, ...what) => draw(g, size, ...what), { round: true });
  const needle = hand(at, new THREE.PlaneGeometry(radius * 0.06, radius).translate(0, radius * 0.36, 0), style.tone.needle, 0.009, needles);
  put(at, new THREE.CircleGeometry(radius * 0.1, 16), bezel, 0, 0, 0.011);
  return { at, radius, face, turn: needle };
}

/** Something that turns round a dial's centre. Returns a function that points it at a share of the scale. */
function hand(at, geometry, color, z, kept = null) {
  const mesh = put(at, geometry, glow(color), 0, 0, z);
  kept?.push(mesh.material);
  const turn = (value) => { mesh.rotation.z = -angleOf(value); mesh.visible = value != null; };
  return turn;
}

/** A small triangle on the edge of a dial, pointing in at the scale. */
const marker = (d, color) => hand(d.at, new THREE.CircleGeometry(d.radius * 0.17, 3, Math.PI / 6).rotateZ(Math.PI / 3).translate(0, d.radius * 0.92, 0), color, 0.008);

// Rev counters, up on the cowl where they are nearest the road. The lamp lights when that engine is in trouble.
const revs = [-1, 1].map((side) => {
  const d = dial(panel, side * 0.062, -0.18, 0.05, (g, size) => {
    drawScale(g, size, 10, 5, [[0.9, 1, HOT]]);
    write(g, side < 0 ? 'L' : 'R', size / 2, size * 0.8, size * 0.24);
  });
  d.at.position.z = 0.02;
  const lamp = put(d.at, new THREE.SphereGeometry(0.011, 12, 8), glow(0), 0, 0.062, 0);
  return { turn: d.turn, face: d.face, lamp: lamp.material };
});

// Warnings, over the speedometer.
const warningStrip = new THREE.Group();
panel.add(warningStrip);
const warnings = surface(warningStrip, 0.62, 0.036, (g, w, h, text) => { if (text) { g.fillStyle = HOT; g.fillRect(0, 0, w, h); write(g, text.toUpperCase(), w / 2, h * 0.54, Math.min(h * 0.8, (w / text.length) * 1.6), '#1a0a04'); } }, { x: 0, y: -0.277 });

// Speed, with a red marker at the speed that wrecks you if you hit something.
const speedo = dial(panel, 0, -0.432, 0.125, (g, size, speed, bonus) => {
  drawScale(g, size, 24, 4);
  for (let v = 0; v <= TOP_SPEED; v += 200) {
    const a = angleOf(v / TOP_SPEED);
    write(g, String(v / 100), size / 2 + Math.sin(a) * size * 0.32, size / 2 - Math.cos(a) * size * 0.32, size * 0.08, tone.dim);
  }
  write(g, speed, size / 2, size * 0.7, size * 0.17);
  write(g, 'KM/H', size / 2, size * 0.82, size * 0.065, tone.dim);
  write(g, bonus, size / 2, size * 0.91, size * 0.065, tone.ok);
});
const wreckMark = marker(speedo, 0xff5a36);

// The engines: a picture of each, with its heat, vents and health (engineGauge.js).
const engineGauges = [-1, 1].map((side) => surface(panel, 0.22, 0.29, drawEngine, { x: side * 0.255, y: -0.45 }));

// Tiles that light up: what the air, the road and the brakes are doing.
const tiles = [-1, 1].map((side) => surface(panel, 0.18, 0.1, (g, w, h, lit) => {
  lit.forEach(([text, on, color], i) => {
    const x = (i % 2) * w / 2, y = Math.floor(i / 2) * h / 2;
    g.fillStyle = on ? color : tone.unlit;
    g.fillRect(x + 3, y + 3, w / 2 - 6, h / 2 - 6);
    write(g, text, x + w / 4, y + h / 4 + 1, h * (text.length > 5 ? 0.21 : 0.25), on ? '#1a0f08' : tone.unlitInk);
  });
}, { x: -0.475, y: -0.45 - side * 0.056, back: '#14100c' }));

// Fuel, with a marker at what it takes to finish. Under it, water on a pod with a kit.
const fuel = dial(panel, 0.475, -0.44, 0.09, (g, size, pct, spare, map, low) => {
  drawScale(g, size, 8, 4, [[0, 0.15, HOT]]);
  write(g, 'E', size * 0.27, size * 0.6, size * 0.1, tone.dim);
  write(g, 'F', size * 0.73, size * 0.6, size * 0.1, tone.dim);
  write(g, 'FUEL', size / 2, size * 0.32, size * 0.1, tone.dim);
  write(g, `${pct}%`, size / 2, size * 0.69, size * 0.14, low ? HOT : tone.ink);
  write(g, spare, size / 2, size * 0.81, size * 0.09, low ? HOT : tone.dim);
  write(g, map, size / 2, size * 0.91, size * 0.08, map === 'RICH' ? tone.warm : map === 'LEAN' ? tone.blue : tone.dim);
});
const fuelNeed = marker(fuel, 0xffffff);
const water = new THREE.Group();
water.position.set(0.475, -0.565, 0);
panel.add(water);
put(water, new THREE.PlaneGeometry(0.15, 0.02), padding, 0, 0, 0.003);
const waterFill = put(water, new THREE.PlaneGeometry(0.146, 0.014).translate(0.073, 0, 0), glow(0x5aa8ff), -0.073, 0, 0.005);

// Mouse steering (and the steadied controller layouts): where the wheel is, along the foot of the panel.
const steer = new THREE.Group();
steer.position.set(0, -0.588, 0);
panel.add(steer);
put(steer, new THREE.PlaneGeometry(0.24, 0.018), padding, 0, 0, 0.003);
const steerDead = put(steer, new THREE.PlaneGeometry(1, 0.012), glow(0x4a3b2c), 0, 0, 0.004);
const steerFill = put(steer, new THREE.PlaneGeometry(1, 0.008).translate(0.5, 0, 0), glow(0xffcf8a), 0, 0, 0.005);
const steerMark = put(steer, new THREE.PlaneGeometry(0.005, 0.018), glow(0xff5a36), 0, 0, 0.006);
const STEER_HALF = 0.115;

/* ---------- Every frame ---------- */

/** Fits the dashboard out for a pod: its maker's trim, and its paint. */
export function dressDash(spec) {
  const { base, accent } = spec.livery, name = trimOf(spec), key = `${name}|${base}|${accent}`;
  if (key === wearing) return;
  wearing = key;
  style = trimStyle(name);
  tone = style.tone;
  paint.color.set(style.cowl ?? base);
  paint.metalness = style.cowlMetal;
  const map = panelFace(name);
  Object.assign(panelMetal, { map, emissiveMap: map, metalness: style.metal, needsUpdate: true });
  panelMetal.color.set(map ? 0xffffff : BARE_PANEL.color);
  panelMetal.emissive.set(map ? 0x5c5955 : BARE_PANEL.emissive);
  padding.color.set(style.padding);
  bezel.color.set(style.bezel);
  for (const needle of needles) needle.color.set(tone.needle);
  for (const face of faces) face();
  wearGloves(style.gloves);
  for (const group of trim) { group.parent.remove(group); group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); }
  trim = buildTrim(name, { base, accent });
  body.add(trim[0]);
  frame.add(trim[1]);
}
let trim = /** @type {THREE.Object3D[]} */ ([]);

export function updateDash(pod, dt) {
  const fit = Math.min(1, camera.aspect / FULL_ASPECT);
  body.scale.set(fit, fit, 1);
  body.position.y = PANEL_FOOT * (1 - fit);
  frame.scale.x = camera.aspect / FRAME_ASPECT;

  const { engineL, engineR, cockpit } = pod.components;
  const engines = [engineL, engineR];
  const redLine = redLineOf(pod);
  const racing = pod.state === 'racing';
  engines.forEach((engine, i) => {
    const out = engine.flameout > 0;
    revs[i].face('revs');
    revs[i].turn(engine.power);
    revs[i].lamp.color.set(racing && (out || engine.heat > redLine) ? 0xff3010 : 0x3a1a12);
    const tank = tankLevel(pod, i ? 'engineR' : 'engineL'), side = i ? 1 : -1;
    const reading = { ...engineReading(engine, side, redLine, hudState.handVents ? null : hudState.heatTarget, tank, pod.spec), ...engineNumbers(engine, side, tank, dt), paint: style.case };
    engineGauges[i](readingKey(reading), reading);
  });

  warningStrip.visible = !!hudState.warning;
  warnings(hudState.warning, hudState.warning);
  const speed = hudText('hud-spd'), bonus = `HEAT ${hudText('heat-bonus')}`;
  speedo.face(`${speed}|${bonus}`, speed, bonus);
  speedo.turn(pod.speed * SPEED_DISPLAY / TOP_SPEED);
  wreckMark(wreckSpeed(pod) * SPEED_DISPLAY / TOP_SPEED);

  const { tow, wash, course, heatTag } = hudState;
  const on = (engine, key) => racing && engine[key] > (key === 'airBrake' ? 0.2 : 0.5);
  const sides = (key) => `${on(engineL, key) ? 'L' : ''}${on(engineR, key) ? 'R' : ''}`;
  const burn = sides('afterburner'), brake = sides('airBrake');
  const air = [[tow >= 2 ? `TOW ${tow}` : 'TOW', tow >= 2, tone.blue], [wash === 'smoke' ? 'SMOKE' : 'WASH', wash === 'wash' || wash === 'smoke', '#ff9a3c'], ['STALL', wash === 'stall', HOT], [heatTag || 'SLAG', heatTag !== '', '#ff9a3c']];
  const road = [[burn.length === 1 ? `BURN ${burn}` : 'BURN', burn !== '', tone.ink], [brake.length === 1 ? `BRAKE ${brake}` : 'BRAKE', brake !== '', tone.blue],
    [course === 'penalty' ? 'GATE' : course === 'pit' ? 'PIT' : 'ROUGH', course !== '', course === 'penalty' ? HOT : course === 'pit' ? tone.blue : '#ff9a3c'], ['WATER', pod.waterFlow > 0, tone.blue]];
  tiles[0](String(air), air);
  tiles[1](String(road), road);

  const { fuelPct, needPct, short } = hudState;
  const pct = hudText('fuel-pct'), map = hudText('fuel-map').toUpperCase();
  const spare = !pod.active ? '' : short ? 'SHORT' : hudText('fuel-spare').toUpperCase();
  const low = short || fuelPct < 15;
  fuel.face(`${pct}|${spare}|${map}|${low}`, pct, spare, map, low);
  fuel.turn(fuelPct / 100);
  fuelNeed(pod.active ? needPct / 100 : null);
  const tank = waterCapacity(pod);
  water.visible = tank > 0;
  if (tank > 0) waterFill.scale.x = Math.max(0.001, clamp(pod.water / tank, 0, 1));

  crackWindow(cockpit.integrity, dt);
  audio.openAir = isOpen();
  moveHands(pod, dt);
  const wheel = hudState.mouse;
  steer.visible = wheel != null && wheel.locked;
  if (steer.visible) {
    steerDead.scale.x = Math.max(0.001, wheel.dead * 2 * STEER_HALF);
    steerFill.scale.x = wheel.balance * STEER_HALF || 0.0001;
    steerMark.position.x = wheel.wheel * STEER_HALF;
  }
}
