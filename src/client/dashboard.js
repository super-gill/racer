/**
 * The cockpit's dashboard: real instruments that show, in the cockpit view, everything the race display on
 * the page shows in the other views. Left to right:
 *
 *   race screen, condition of each part, left lever, left engine heat, speed, right engine heat, right lever, fuel, map
 *
 * with a rev counter for each engine up on the cowl, warnings in a strip over the speedometer, and lit tiles
 * under the heat gauges. What it shows comes from the pod and from what hud.js has already worked out.
 *
 * It is built around the driver's eye: x is right, y up, -z ahead. The panel stands PANEL_Z ahead. Dials have
 * a drawn face and a needle that turns. Faces and screens are only drawn again when what is on them changes.
 */
import * as THREE from 'three';
import { scene, camera } from './scene.js';
import { hudState, hudText } from './hud.js';
import { $ } from './dom.js';
import { SPEED_DISPLAY } from '../shared/config.js';
import { redLineOf } from '../shared/podBuild.js';
import { wreckSpeed } from '../shared/damage.js';
import { waterCapacity } from '../shared/water.js';
import { tuning } from '../shared/tuning.js';
import { clamp } from '../shared/utils.js';

const PANEL_Z = -0.9;
const FACE = '#14100c', INK = '#ffcf8a', DIM = '#9c8060', HOT = '#ff5a36', OK = '#9fdc6a', BLUE = '#5aa8ff';
const FULL_ASPECT = 1.68;        // windows narrower than this get a smaller dashboard, so both ends stay in view
const PANEL_FOOT = -0.63;        // the bottom of the window at the panel, which shrinking keeps in place
const SWEEP = 2.3;               // a dial's needle turns this far (radians) either side of straight up
const TOP_SPEED = 1200;          // km/h at the end of the speedometer
const PX = 1400;                 // canvas pixels per unit of panel

/** The whole dashboard, placed at the eye by cockpitView.js. Its parts sit in `body`, which fits it to the window. */
export const dash = new THREE.Group();
dash.visible = false;
scene.add(dash);
const body = new THREE.Group();
dash.add(body);

const paint = new THREE.MeshStandardMaterial({ metalness: 0.3, roughness: 0.55, side: THREE.DoubleSide });
const panelMetal = new THREE.MeshStandardMaterial({ color: 0x3a3129, emissive: 0x2a2119, metalness: 0.3, roughness: 0.75 });
const padding = new THREE.MeshStandardMaterial({ color: 0x1b1612, roughness: 0.9 });
const bezel = new THREE.MeshStandardMaterial({ color: 0x9a9184, emissive: 0x1c1916, metalness: 0.7, roughness: 0.4 });
const glow = (color) => new THREE.MeshBasicMaterial({ color, fog: false, toneMapped: false });

/** Adds a mesh to a group at x, y, and z in front of the panel. */
function put(group, geometry, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  group.add(mesh);
  return mesh;
}

/* ---------- The panel ---------- */

/** The cowl: arches over the panel from its padded edge, narrowing towards the nose. */
function cowlPoint(across, along, out) {
  const half = 1.45 - 0.95 * along, peak = -0.235 - 0.055 * along;
  return out.set(across * half, peak - 0.5 * Math.abs(across) ** 2.6, PANEL_Z - 0.8 * along);
}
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
body.add(panel);

/* ---------- Instruments ---------- */

/**
 * A drawn surface w by h units. draw(g, w, h) works in canvas pixels, and only runs when the key passed to
 * show() is a new one.
 */
function surface(group, w, h, draw, { round = false, z = 0.004, x = 0, y = 0 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * PX); canvas.height = Math.round(h * PX);
  const g = canvas.getContext('2d'), texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({ map: texture, fog: false, toneMapped: false });
  put(group, round ? new THREE.CircleGeometry(w / 2, 40) : new THREE.PlaneGeometry(w, h), material, x, y, z);
  let shown = null;
  return (key, ...what) => {
    if (key === shown) return;
    shown = key;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = FACE;
    g.fillRect(0, 0, canvas.width, canvas.height);
    draw(g, canvas.width, canvas.height, ...what);
    texture.needsUpdate = true;
  };
}

function write(g, text, x, y, size, color = INK, align = 'center') {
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
    g.fillStyle = INK;
    g.fillRect(-size * (long ? 0.011 : 0.006), -r, size * (long ? 0.022 : 0.012), r * (long ? 0.2 : 0.12));
    g.restore();
  }
  g.restore();
}

/** A round dial: a metal rim, a face (see surface) and a needle. turn(0 to 1) moves the needle. */
function dial(group, x, y, radius, draw, needleColor = 0xfff4e0) {
  const at = new THREE.Group();
  at.position.set(x, y, 0);
  group.add(at);
  put(at, new THREE.TorusGeometry(radius, radius * 0.07 + 0.002, 8, 40), bezel, 0, 0, 0.004);
  const face = surface(at, radius * 2, radius * 2, (g, size, _, ...what) => draw(g, size, ...what), { round: true });
  const needle = hand(at, new THREE.PlaneGeometry(radius * 0.06, radius).translate(0, radius * 0.36, 0), needleColor, 0.009);
  put(at, new THREE.CircleGeometry(radius * 0.1, 16), bezel, 0, 0, 0.011);
  return { at, radius, face, turn: needle };
}

/** Something that turns round a dial's centre. Returns a function that points it at a share of the scale. */
function hand(at, geometry, color, z) {
  const mesh = put(at, geometry, glow(color), 0, 0, z);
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
  d.face('revs');
  const lamp = put(d.at, new THREE.SphereGeometry(0.011, 12, 8), glow(0), 0, 0.062, 0);
  return { turn: d.turn, lamp: lamp.material };
});

// Warnings, over the speedometer.
const warnings = surface(panel, 0.62, 0.036, (g, w, h, text) => { if (text) { g.fillStyle = HOT; g.fillRect(0, 0, w, h); write(g, text.toUpperCase(), w / 2, h * 0.54, Math.min(h * 0.8, (w / text.length) * 1.6), '#1a0a04'); } }, { x: 0, y: -0.277 });

// Speed, with a red marker at the speed that wrecks you if you hit something.
const speedo = dial(panel, 0, -0.432, 0.125, (g, size, speed, bonus) => {
  drawScale(g, size, 24, 4);
  for (let v = 0; v <= TOP_SPEED; v += 200) {
    const a = angleOf(v / TOP_SPEED);
    write(g, String(v / 100), size / 2 + Math.sin(a) * size * 0.32, size / 2 - Math.cos(a) * size * 0.32, size * 0.08, DIM);
  }
  write(g, speed, size / 2, size * 0.7, size * 0.17);
  write(g, 'KM/H', size / 2, size * 0.82, size * 0.065, DIM);
  write(g, bonus, size / 2, size * 0.91, size * 0.065, OK);
});
const wreckMark = marker(speedo, 0xff5a36);

// Engine heat, each with its vents under it: the slot fills green from the middle as they open.
const heats = [-1, 1].map((side) => {
  const d = dial(panel, side * 0.235, -0.387, 0.08, (g, size, sweet, redLine) => {
    drawScale(g, size, 10, 5, [[sweet, redLine, OK], [redLine, 1, HOT]]);
    write(g, side < 0 ? 'L' : 'R', size / 2, size * 0.72, size * 0.17);
    write(g, 'HEAT', size / 2, size * 0.87, size * 0.1, DIM);
  });
  put(panel, new THREE.PlaneGeometry(0.13, 0.016), padding, side * 0.235, -0.484, 0.003);
  const vent = put(panel, new THREE.PlaneGeometry(0.126, 0.011), glow(0x9fdc6a), side * 0.235, -0.484, 0.005);
  return { ...d, target: marker(d, 0xffffff), vent };
});

// Tiles that light up: what the air, the road and the brakes are doing.
const tiles = [-1, 1].map((side) => surface(panel, 0.19, 0.095, (g, w, h, lit) => {
  lit.forEach(([text, on, color], i) => {
    const x = (i % 2) * w / 2, y = Math.floor(i / 2) * h / 2;
    g.fillStyle = on ? color : '#241c15';
    g.fillRect(x + 3, y + 3, w / 2 - 6, h / 2 - 6);
    write(g, text, x + w / 4, y + h / 4 + 1, h * 0.25, on ? '#1a0f08' : '#6b5844');
  });
}, { x: side * 0.235, y: -0.553 }));

// Levers: a slot for each with the handle where the lever is, and a red pointer at what the engine is giving.
const LEVER_TRAVEL = 0.085;
const levers = [-1, 1].map((side) => {
  const at = new THREE.Group();
  at.position.set(side * 0.385, -0.45, 0);
  panel.add(at);
  put(at, new THREE.PlaneGeometry(0.05, 0.225), padding, 0, 0, 0.002);
  put(at, new THREE.PlaneGeometry(0.008, 0.2), glow(0x050403), 0, 0, 0.003);
  put(at, new THREE.PlaneGeometry(0.044, 0.003), glow(0x9c8060), 0, 0, 0.004);
  const output = put(at, new THREE.PlaneGeometry(0.05, 0.006), glow(0xff5a36), 0, 0, 0.005);
  const handle = put(at, new THREE.CapsuleGeometry(0.011, 0.026, 4, 10).rotateZ(Math.PI / 2), bezel, 0, 0, 0.018);
  return { output, handle };
});

// Fuel, with a marker at what it takes to finish. Under it, water on a pod with a kit.
const fuel = dial(panel, 0.52, -0.445, 0.085, (g, size, pct, spare, map, low) => {
  drawScale(g, size, 8, 4, [[0, 0.15, HOT]]);
  write(g, 'E', size * 0.27, size * 0.6, size * 0.1, DIM);
  write(g, 'F', size * 0.73, size * 0.6, size * 0.1, DIM);
  write(g, 'FUEL', size / 2, size * 0.32, size * 0.1, DIM);
  write(g, `${pct}%`, size / 2, size * 0.69, size * 0.14, low ? HOT : INK);
  write(g, spare, size / 2, size * 0.81, size * 0.09, low ? HOT : DIM);
  write(g, map, size / 2, size * 0.91, size * 0.08, map === 'RICH' ? '#ff9a3c' : map === 'LEAN' ? BLUE : DIM);
});
const fuelNeed = marker(fuel, 0xffffff);
const water = new THREE.Group();
water.position.set(0.52, -0.562, 0);
panel.add(water);
put(water, new THREE.PlaneGeometry(0.15, 0.02), padding, 0, 0, 0.003);
const waterFill = put(water, new THREE.PlaneGeometry(0.146, 0.014).translate(0.073, 0, 0), glow(0x5aa8ff), -0.073, 0, 0.005);

/** Condition: the pod from above, each part green, amber or red, as on the race display. */
const conditionColor = (integrity) => (integrity < 0.35 ? HOT : integrity < 0.75 ? '#ffb347' : OK);
const condition = surface(panel, 0.15, 0.19, (g, w, h, parts) => {
  const part = (x, y, pw, ph, percent) => {
    g.fillStyle = conditionColor(percent / 100);
    g.beginPath();
    g.roundRect(x - pw / 2, y, pw, ph, pw * 0.45);
    g.fill();
    write(g, String(percent), x, y + ph / 2, w * 0.13, '#1a0f08');
  };
  g.strokeStyle = DIM;
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(w * 0.27, h * 0.45); g.lineTo(w / 2, h * 0.66); g.lineTo(w * 0.73, h * 0.45);
  g.moveTo(w * 0.27, h * 0.2); g.lineTo(w * 0.73, h * 0.2);
  g.stroke();
  part(w * 0.24, h * 0.06, w * 0.3, h * 0.44, parts[0]);
  part(w * 0.76, h * 0.06, w * 0.3, h * 0.44, parts[1]);
  part(w * 0.5, h * 0.58, w * 0.32, h * 0.34, parts[2]);
}, { x: -0.52, y: -0.465 });

// The race: lap, place and times (on a sprint the distance to go, top speed and the speed trap).
const raceScreen = surface(panel, 0.27, 0.215, (g, w, h, t) => {
  write(g, t.lapLabel, w * 0.06, h * 0.1, h * 0.1, DIM, 'left');
  write(g, 'POS', w * 0.94, h * 0.1, h * 0.1, DIM, 'right');
  write(g, t.lap, w * 0.06, h * 0.28, h * (t.lap.length > 4 ? 0.15 : 0.2), INK, 'left');
  write(g, t.pos, w * 0.94, h * 0.28, h * 0.2, INK, 'right');
  t.rows.forEach(([label, value], i) => {
    const y = h * (0.52 + i * 0.18);
    write(g, label, w * 0.06, y, h * 0.1, DIM, 'left');
    write(g, value, w * 0.94, y, h * 0.135, INK, 'right');
  });
}, { x: -0.765, y: -0.498 });
put(panel, new THREE.PlaneGeometry(0.29, 0.235), padding, -0.765, -0.498, 0.002);

// The map is the race display's own, on a screen.
const mapTexture = new THREE.CanvasTexture(/** @type {any} */ ($('minimap')));
mapTexture.colorSpace = THREE.SRGBColorSpace;
put(panel, new THREE.PlaneGeometry(0.245, 0.235), padding, 0.76, -0.488, 0.002);
put(panel, new THREE.PlaneGeometry(0.225, 0.215), glow(FACE), 0.76, -0.488, 0.003);
put(panel, new THREE.PlaneGeometry(0.215, 0.215), new THREE.MeshBasicMaterial({ map: mapTexture, transparent: true, fog: false, toneMapped: false }), 0.76, -0.488, 0.005);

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

/** The dashboard wears the pod's paint. */
export function paintDash(color) { paint.color.set(color); }

/** Tenths are as fine as you can read on the move, and the screen then needs drawing ten times a second, not sixty. */
const tenths = (time) => time.replace(/(\.\d)\d+$/, '$1');

export function updateDash(pod) {
  const fit = Math.min(1, camera.aspect / FULL_ASPECT);
  body.scale.set(fit, fit, 1);
  body.position.y = PANEL_FOOT * (1 - fit);

  const { engineL, engineR, cockpit } = pod.components;
  const engines = [engineL, engineR];
  const redLine = redLineOf(pod), sweet = Math.min(tuning.heatSweetSpot, redLine - 0.05);
  const racing = pod.state === 'racing';
  engines.forEach((engine, i) => {
    const out = engine.flameout > 0;
    revs[i].turn(engine.power);
    revs[i].lamp.color.set(racing && (out || engine.heat > redLine) ? 0xff3010 : 0x3a1a12);
    heats[i].face(`${sweet}|${redLine}`, sweet, redLine);
    heats[i].turn(engine.heat);
    heats[i].target(hudState.handVents ? null : hudState.heatTarget);
    heats[i].vent.scale.x = Math.max(0.02, engine.flapPos);
    levers[i].handle.position.y = (i ? pod.levers.right : pod.levers.left) * LEVER_TRAVEL;
    levers[i].output.position.y = engine.power * (engine.reverser > 0.5 ? -1 : 1) * LEVER_TRAVEL;
  });

  warnings(hudState.warning, hudState.warning);
  const speed = hudText('hud-spd'), bonus = `HEAT ${hudText('heat-bonus')}`;
  speedo.face(`${speed}|${bonus}`, speed, bonus);
  speedo.turn(pod.speed * SPEED_DISPLAY / TOP_SPEED);
  wreckMark(wreckSpeed(pod) * SPEED_DISPLAY / TOP_SPEED);

  const { tow, wash, course, heatTag } = hudState;
  const on = (engine, key) => racing && engine[key] > (key === 'airBrake' ? 0.2 : 0.5);
  const sides = (key) => `${on(engineL, key) ? 'L' : ''}${on(engineR, key) ? 'R' : ''}`;
  const burn = sides('afterburner'), brake = sides('airBrake');
  const air = [[tow >= 2 ? `TOW ${tow}` : 'TOW', tow >= 2, BLUE], [wash === 'smoke' ? 'SMOKE' : 'WASH', wash === 'wash' || wash === 'smoke', '#ff9a3c'], ['STALL', wash === 'stall', HOT], [heatTag || 'SLAG', heatTag !== '', '#ff9a3c']];
  const road = [[burn.length === 1 ? `BURN ${burn}` : 'BURN', burn !== '', INK], [brake.length === 1 ? `BRAKE ${brake}` : 'BRAKE', brake !== '', BLUE],
    [course === 'penalty' ? 'GATE' : course === 'pit' ? 'PIT' : 'ROUGH', course !== '', course === 'penalty' ? HOT : course === 'pit' ? BLUE : '#ff9a3c'], ['WATER', pod.waterFlow > 0, BLUE]];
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

  const parts = [engineL, engineR, cockpit].map((part) => Math.ceil(part.integrity * 100));
  condition(String(parts), parts);
  const race = {
    lapLabel: hudText('hud-lap-label').toUpperCase(), lap: hudText('hud-lap'), pos: hudText('hud-pos'),
    rows: [['RACE', tenths(hudText('hud-time'))], ...['laptime', 'best'].map((id) => [hudText(`hud-${id}-label`).toUpperCase(), id === 'laptime' ? tenths(hudText('hud-laptime')) : hudText('hud-best')])],
  };
  raceScreen(JSON.stringify(race), race);
  mapTexture.needsUpdate = true;

  const wheel = hudState.mouse;
  steer.visible = wheel != null && wheel.locked;
  if (steer.visible) {
    steerDead.scale.x = Math.max(0.001, wheel.dead * 2 * STEER_HALF);
    steerFill.scale.x = wheel.balance * STEER_HALF || 0.0001;
    steerMark.position.x = wheel.wheel * STEER_HALF;
  }
}
