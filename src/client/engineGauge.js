/**
 * The engine displays on the cockpit's dashboard (dashboard.js): one rugged little colour screen for each
 * engine, in a steel case in its maker's colour (paint) that somebody has knocked about. It shows the engine
 * cut down the middle, nozzle at the foot, in the shape of the one that is fitted:
 *
 *   the engine   its four sections (fan, compressor, burner, turbine) go from green to amber to red as it
 *                wears, hot end first. The two chambers in the middle glow with its heat, and a flame under it
 *                is the afterburner
 *   HEAT         blocks up the inner side, red from the red line; the white line is the heat the cooler holds,
 *                and the column gets a green frame while the vents are open. Over it, the heat as a number and
 *                the highest it has been in the last few seconds
 *   FUEL         blocks up the outer side, with what is left in that engine's tank as a number over it
 *   the strip    the one word that matters most: OUT, STALL, HOT, DAMAGE, WORN or OK
 *
 * Everything is laid out in a space W by H, whatever the size of the surface it is drawn on.
 */
import { PodFactory } from './podFactory.js';
import { clamp, lerp } from '../shared/utils.js';

const W = 308, H = 406;
const GOOD = '#8fd14f', WORN = '#ffb02e', BAD = '#ff4b2b', FUEL = '#57c8c0', UNLIT = '#1d2a1e', LABEL = '#d9c79a', SCREEN = '#0a120c';
const CX = W / 2, NOSE = 50, TAIL = 292;            // the engine on the screen: its middle, intake lip and nozzle
const BODY = 45, WIDEST = 66;                       // half the width of its body, and the most the intake can flare
const COLUMN = { top: 92, height: 200, width: 24, blocks: 10 };
const LOW_FUEL = 0.15;
const HOLD = 10;                                    // seconds the highest heat stays up, to read after a burn
/** The sections from the nozzle up: where each starts and ends along the engine, 0 the nozzle to 1 the lip. */
const TURBINE = 0, BURNER = 1, COMPRESSOR = 2, FAN = 3;
const SECTIONS = [[0, 0.32], [0.32, 0.55], [0.55, 0.84], [0.84, 1]];

/* ---------- What it shows ---------- */

/** What the display shows, rounded to what can be seen, so it is only drawn again when it would change. side: -1 left, 1 right. */
export function engineReading(engine, side, redLine, target, fuel, spec) {
  const pct = (v) => Math.round(clamp(v, 0, 1) * 50) / 50, health = Math.ceil(engine.integrity * 50) / 50;
  const out = engine.flameout > 0 || fuel <= 0;           // an engine with no fuel never relights
  const [word, color] = out ? ['OUT', BAD] : engine.stall > 0 ? ['STALL', BAD] : engine.heat > redLine ? ['HOT', BAD]
    : engine.integrity < 0.35 ? ['DAMAGE', BAD] : engine.integrity < 0.75 ? ['WORN', WORN] : ['OK', GOOD];
  return { side, spec, redLine, target, health, word, color, heat: out ? 0 : pct(engine.heat), column: pct(engine.heat),
    fuel: pct(fuel), vent: engine.flapPos > 0.15, burn: Math.round(engine.afterburner * 3) / 3 };
}
const peaks = [{ heat: 0, age: 0 }, { heat: 0, age: 0 }];
/** The numbers over the columns, in percent: heat now, its peak in the last HOLD seconds, and the fuel left (rounded up, so 0 is dry). */
export function engineNumbers(engine, side, fuel, dt) {
  const top = peaks[side < 0 ? 0 : 1];
  top.age += dt;
  if (engine.heat >= top.heat || top.age > HOLD) { top.heat = engine.heat; top.age = 0; }
  return { now: Math.round(engine.heat * 100), peak: Math.round(top.heat * 100), left: Math.ceil(clamp(fuel, 0, 1) * 100) };
}
/** The engine doesn't change in a race, so its size stands for the spec. */
export const readingKey = (r) => `${r.paint}|${r.spec.engine.length}|${r.spec.engine.bodyRadius}|${r.redLine}|${r.target}|${r.health}|${r.word}|${r.heat}|${r.column}|${r.fuel}|${r.vent}|${r.burn}|${r.now}|${r.peak}|${r.left}`;

/** A section's colour: they go one after another, amber and then red, the turbine first. */
function sectionColor(health, section) {
  const wear = (1 - health) * SECTIONS.length * 1.15;
  return wear > section + 1 ? BAD : wear > section + 0.25 ? WORN : GOOD;
}

/* ---------- The case ---------- */

function write(g, text, x, y, size, color) {
  g.fillStyle = color;
  g.font = `900 ${size}px Consolas, Menlo, monospace`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, x, y);
}

/** Painted steel worn through at the edges, a bolt in each corner, the name stencilled on, and a row of buttons. */
function drawCase(g, side, paint) {
  let n = side < 0 ? 77 : 991;                        // the same scratches every time, but not the same on both
  const random = () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
  g.beginPath(); g.roundRect(2, 2, W - 4, H - 4, 16); g.save(); g.clip();
  g.fillStyle = paint; g.fillRect(0, 0, W, H);
  const light = g.createLinearGradient(0, 0, 0, H);
  light.addColorStop(0, 'rgba(255, 255, 220, 0.18)'); light.addColorStop(0.1, 'rgba(0, 0, 0, 0)'); light.addColorStop(1, 'rgba(0, 0, 0, 0.4)');
  g.fillStyle = light; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 130; i++) {
    const along = random(), inwards = 2 + 12 * random() ** 2, [x, y] = [[along * W, inwards], [along * W, H - inwards], [inwards, along * H], [W - inwards, along * H]][i % 4];
    g.fillStyle = random() < 0.5 ? 'rgba(178, 170, 152, 0.75)' : 'rgba(92, 52, 28, 0.8)';
    g.beginPath(); g.ellipse(x, y, 1 + 6 * random(), 1 + 2.6 * random(), 3 * random(), 0, Math.PI * 2); g.fill();
  }
  g.restore();
  for (const [x, y] of [[14, 14], [W - 14, 14], [14, H - 14], [W - 14, H - 14]]) {
    for (const [radius, color] of /** @type {[number, string][]} */ ([[8, '#23261a'], [6, '#a09a86']])) { g.fillStyle = color; g.beginPath(); g.arc(x, y, radius, 0, Math.PI * 2); g.fill(); }
    g.strokeStyle = '#3a382e'; g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(x - 4, y - 2); g.lineTo(x + 4, y + 2); g.stroke();
  }
  for (let i = 0; i < 4; i++) {
    const x = 48 + i * 56;
    g.fillStyle = '#1a1c14'; g.beginPath(); g.roundRect(x, 374, 44, 24, 5); g.fill();
    g.fillStyle = i === 3 ? '#a8402a' : '#c9bd96'; g.beginPath(); g.roundRect(x + 3, 375, 38, 18, 4); g.fill();
    g.fillStyle = 'rgba(0, 0, 0, 0.25)'; g.fillRect(x + 3, 388, 38, 5);
  }
  write(g, side < 0 ? 'ENGINE L' : 'ENGINE R', CX, 17, 19, LABEL);
  g.fillStyle = '#14160f'; g.beginPath(); g.roundRect(20, 30, 268, 338, 14); g.fill();
  screen(g); g.fillStyle = SCREEN; g.fill();
  g.save(); g.clip();
  g.strokeStyle = 'rgba(90, 140, 90, 0.13)'; g.lineWidth = 2;
  g.beginPath();
  for (let x = 26; x < 282; x += 32) { g.moveTo(x, 36); g.lineTo(x, 362); }
  for (let y = 36; y < 362; y += 32) { g.moveTo(26, y); g.lineTo(282, y); }
  g.stroke();
  g.restore();
}
/** The outline of the screen. */
function screen(g) { g.beginPath(); g.roundRect(26, 36, 256, 326, 12); }

/** What is over the picture: the lines it is scanned in, darker corners, and a smear of light. */
function drawGlass(g) {
  screen(g); g.save(); g.clip();
  g.fillStyle = 'rgba(0, 0, 0, 0.22)';
  for (let y = 36; y < 362; y += 4) g.fillRect(26, y, 256, 1.6);
  const dark = g.createRadialGradient(CX, 190, 90, CX, 200, 230);
  dark.addColorStop(0, 'rgba(120, 200, 120, 0.05)'); dark.addColorStop(1, 'rgba(0, 0, 0, 0.5)');
  g.fillStyle = dark; g.fillRect(26, 36, 256, 326);
  g.fillStyle = 'rgba(230, 220, 180, 0.05)';
  g.beginPath(); g.moveTo(26, 36); g.lineTo(150, 36); g.lineTo(60, 362); g.lineTo(26, 362); g.fill();
  g.restore();
}

/** The parts that never change, drawn once at the size they are used at. */
const kept = new Map();
function still(name, width, height, draw) {
  const key = `${name}|${width}|${height}`;
  if (!kept.has(key)) {
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const g = canvas.getContext('2d');
    g.scale(width / W, height / H);
    draw(g);
    kept.set(key, canvas);
  }
  return kept.get(key);
}

/* ---------- The picture ---------- */

/** The engine cut down the middle: the casing either side, the shaft, the rows of blades and the two chambers. */
function drawCutaway(g, { spec, health, heat, redLine, burn }) {
  const { profile, back, front } = PodFactory.engineProfile(spec.engine), outer = profile.slice(1, 9);
  const yOf = (along) => lerp(TAIL, NOSE, along), color = (section) => sectionColor(health, section);
  /** Half its width at a place along it, 0 the nozzle to 1 the lip. */
  const halfAt = (along) => {
    const x = lerp(back, front, along);
    let k = 1;
    while (k < outer.length - 1 && outer[k][1] < x) k++;
    const [r0, x0] = outer[k - 1], [r1, x1] = outer[k];
    return Math.min(WIDEST, lerp(r0, r1, clamp((x - x0) / Math.max(1e-6, x1 - x0), 0, 1)) / spec.engine.bodyRadius * BODY);
  };
  if (burn > 0) {
    const long = 34 * burn, half = halfAt(0) * 0.55, flame = g.createLinearGradient(0, TAIL, 0, TAIL + long);
    flame.addColorStop(0, '#ffe9a0'); flame.addColorStop(1, 'rgba(255, 90, 20, 0)');
    g.fillStyle = flame;
    g.beginPath(); g.moveTo(CX - half, TAIL); g.lineTo(CX + half, TAIL); g.lineTo(CX, TAIL + long); g.fill();
  }
  // Casing, a thick wall with a gap between sections.
  g.lineWidth = 9; g.lineJoin = 'round';
  SECTIONS.forEach(([from, to], section) => {
    g.strokeStyle = color(section);
    for (const side of [-1, 1]) {
      g.beginPath();
      for (let i = 0; i <= 12; i++) { const along = lerp(from + 0.012, to - 0.012, i / 12); g.lineTo(CX + side * halfAt(along), yOf(along)); }
      g.stroke();
    }
  });
  // Shaft, then a row of blades either side of it for each stage.
  g.fillStyle = '#56705a';
  g.fillRect(CX - 4, yOf(0.94), 8, yOf(0.12) - yOf(0.94));
  const blades = (along, section, thick) => {
    const reach = halfAt(along) - 10;
    g.fillStyle = color(section);
    g.fillRect(CX - reach, yOf(along) - thick / 2, reach - 6, thick);
    g.fillRect(CX + 6, yOf(along) - thick / 2, reach - 6, thick);
  };
  blades(0.875, FAN, 9);
  for (let i = 0; i < 5; i++) blades(0.795 - i * 0.05, COMPRESSOR, 6);
  for (let i = 0; i < 3; i++) blades(0.28 - i * 0.055, TURBINE, 7);
  // The chambers: dark when cold, then red, orange, and white past the red line.
  const hot = heat > redLine, top = yOf(0.53), tall = yOf(0.335) - top;
  for (const side of [-1, 1]) {
    const fire = g.createLinearGradient(0, top, 0, top + tall);
    fire.addColorStop(0, hot ? '#ffffff' : '#ffcf5a'); fire.addColorStop(1, hot ? BAD : `rgb(255, ${Math.round(120 - 60 * heat)}, 30)`);
    g.beginPath(); g.roundRect(CX + side * 23 - 13, top, 26, tall, 12);
    g.globalAlpha = heat < 0.04 ? 0 : 0.35 + 0.65 * heat;
    g.fillStyle = fire; g.fill();
    g.globalAlpha = 1;
    g.strokeStyle = color(BURNER); g.lineWidth = 4; g.stroke();
  }
  // Spinner and exhaust cone.
  g.fillStyle = color(FAN);
  g.beginPath(); g.moveTo(CX - 13, yOf(0.91)); g.quadraticCurveTo(CX - 10, NOSE - 2, CX, NOSE - 8); g.quadraticCurveTo(CX + 10, NOSE - 2, CX + 13, yOf(0.91)); g.fill();
  g.fillStyle = color(TURBINE);
  g.beginPath(); g.moveTo(CX - 12, yOf(0.125)); g.lineTo(CX + 12, yOf(0.125)); g.lineTo(CX, yOf(0.02)); g.fill();
}

/** A column of blocks, lit up to a value. color(where up the column, 0 to 1). unlit: the same, for the rest. */
function drawColumn(g, x, value, color, label, unlit = (_at) => UNLIT) {
  const { top, height, width, blocks } = COLUMN, each = height / blocks, lit = value > 0 ? Math.max(1, Math.round(value * blocks)) : 0;
  for (let i = 0; i < blocks; i++) {
    g.fillStyle = (i < lit ? color : unlit)((i + 0.5) / blocks);
    g.fillRect(x - width / 2, top + height - (i + 1) * each + 2, width, each - 4);
  }
  write(g, label, x, top + height + 13, 18, LABEL);
}

export function drawEngine(g, width, height, r) {
  g.drawImage(still(`${r.side}|${r.paint}`, width, height, (to) => drawCase(to, r.side, r.paint)), 0, 0);
  g.save();
  g.scale(width / W, height / H);
  drawCutaway(g, r);
  const heatX = CX - r.side * 104, fuelX = CX + r.side * 104, { top, height: tall, width: wide } = COLUMN;
  drawColumn(g, fuelX, r.fuel, () => (r.fuel < LOW_FUEL ? BAD : FUEL), 'FUEL');
  drawColumn(g, heatX, r.column, (at) => (at > r.redLine ? BAD : at > 0.55 ? WORN : GOOD), 'HEAT', (at) => (at > r.redLine ? '#3d1510' : UNLIT));
  if (r.vent) { g.strokeStyle = GOOD; g.lineWidth = 3; g.strokeRect(heatX - wide / 2 - 4, top - 3, wide + 8, tall + 6); }
  if (r.target != null) { g.fillStyle = '#ffffff'; g.fillRect(heatX - wide / 2 - 5, top + tall * (1 - r.target) - 2.5, wide + 10, 5); }
  const heatColor = (percent) => (percent / 100 > r.redLine ? BAD : percent > 55 ? WORN : GOOD);
  write(g, String(r.left), fuelX, 72, 27, r.fuel < LOW_FUEL ? BAD : FUEL);
  write(g, String(r.now), heatX, 54, 27, heatColor(r.now));
  // Its peak, after a small arrow up.
  write(g, String(r.peak), heatX + 8, 79, 22, heatColor(r.peak));
  const tip = heatX + 1 - 6 * String(r.peak).length;
  g.beginPath(); g.moveTo(tip - 13, 85); g.lineTo(tip - 6.5, 73); g.lineTo(tip, 85); g.fill();
  const fine = r.color === GOOD;
  g.fillStyle = fine ? '#1c3118' : r.color; g.fillRect(34, 326, 240, 31);
  write(g, r.word, CX, 343, 28, fine ? GOOD : '#120603');
  g.restore();
  g.drawImage(still('glass', width, height, drawGlass), 0, 0);
}
