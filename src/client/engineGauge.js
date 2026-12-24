/**
 * The engine pictures on the cockpit's dashboard (dashboard.js): each of your engines from above, nozzle at
 * the foot, in the shape of the one that is fitted. Meant to be read at a glance, so each thing says one thing:
 *
 *   the engine   its colour is its health: green, amber, red. A flame under it is the afterburner
 *   HEAT         the bar on the inner side. The top of the scale is the red line and past it, the green mark the
 *                sweet spot, the white pointer the heat the cooler holds; the frame goes green as the vents open
 *   FUEL         the bar on the outer side; red when low
 *   a word       only when something is wrong: OUT, STALL or HOT
 */
import { PodFactory } from './podFactory.js';
import { clamp, lerp } from '../shared/utils.js';

const INK = '#ffcf8a', DIM = '#9c8060', HOT = '#ff5a36', WORN = '#ffb347', OK = '#9fdc6a', WARM = '#ff9a3c', EMPTY = '#2b2119';
const TOP = 0.07, FOOT = 0.8;        // where the intake lip and the nozzle sit, as shares of the picture's height
const FATTER = 1.25;                 // drawn a little stouter than it is
const LOW_FUEL = 0.15;

/** Green, amber once worn, red when close to giving out: the same steps as the race display. */
export const healthColor = (integrity) => (integrity < 0.35 ? HOT : integrity < 0.75 ? WORN : OK);

/** What the picture shows, rounded to what can be seen, so it is only drawn again when it would change. side: -1 left, 1 right. */
export function engineReading(engine, side, redLine, sweet, target, fuel, spec) {
  const pct = (v) => Math.round(clamp(v, 0, 1) * 100) / 100, out = engine.flameout > 0;
  return { side, redLine, sweet, target, spec, heat: pct(engine.heat), vent: engine.flapPos > 0.15, fuel: pct(fuel), out,
    color: healthColor(engine.integrity), burn: Math.round(engine.afterburner * 3) / 3,
    word: out ? 'OUT' : engine.stall > 0 ? 'STALL' : engine.heat > redLine ? 'HOT' : '' };
}
/** The engine and livery don't change in a race, so its size stands for the spec. */
export const readingKey = (r) => `${r.spec.engine.length}|${r.spec.engine.bodyRadius}|${r.spec.engine.intake}|${r.redLine}|${r.sweet}|${r.target}|${r.heat}|${r.vent}|${r.fuel}|${r.color}|${r.burn}|${r.word}`;

export function drawEngine(g, w, h, r) {
  const { side, spec, heat } = r;
  const { profile, exit, back, front } = PodFactory.engineProfile(spec.engine);
  const scale = (h * (FOOT - TOP)) / (front - back), wide = scale * FATTER, cx = w / 2;
  const yOf = (x) => h * FOOT - (x - back) * scale;
  const label = (text, x, y, size, color) => { g.fillStyle = color; g.font = `bold ${size}px Consolas, Menlo, monospace`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x, y); };

  // Afterburner.
  if (r.burn > 0) {
    const half = exit * wide * 0.8, y = h * FOOT, long = h * 0.18 * r.burn;
    const flame = g.createLinearGradient(0, y, 0, y + long);
    flame.addColorStop(0, '#fff3c4'); flame.addColorStop(0.4, '#ffb03a'); flame.addColorStop(1, 'rgba(255, 90, 40, 0)');
    g.fillStyle = flame;
    g.beginPath(); g.moveTo(cx - half, y); g.lineTo(cx + half, y); g.lineTo(cx, y + long); g.fill();
  }

  // The engine, all one colour, rounded by shading.
  const outer = profile.slice(1, 9), shape = new Path2D();
  outer.forEach(([radius, x], i) => (i ? shape.lineTo(cx - radius * wide, yOf(x)) : shape.moveTo(cx - radius * wide, yOf(x))));
  [...outer].reverse().forEach(([radius, x]) => shape.lineTo(cx + radius * wide, yOf(x)));
  shape.closePath();
  const R = spec.engine.bodyRadius * wide * 1.1;
  g.fillStyle = r.color;
  g.fill(shape);
  const round = g.createLinearGradient(cx - R, 0, cx + R, 0);
  round.addColorStop(0, 'rgba(0, 0, 0, 0.45)'); round.addColorStop(0.35, 'rgba(255, 255, 255, 0.18)'); round.addColorStop(1, 'rgba(0, 0, 0, 0.5)');
  g.fillStyle = round;
  g.fill(shape);
  g.save();
  g.clip(shape);
  g.strokeStyle = 'rgba(0, 0, 0, 0.45)';
  g.lineWidth = h * 0.009;
  for (const [, x] of [profile[2], profile[5]]) { g.beginPath(); g.moveTo(0, yOf(x)); g.lineTo(w, yOf(x)); g.stroke(); }
  g.restore();
  // The intake, with the spinner or shock cone standing out of it.
  const mouth = spec.engine.intakeRadius * wide, shock = spec.engine.intake === 'shock cone', nose = mouth * (shock ? 0.56 : 0.36);
  g.fillStyle = '#120d0a';
  g.beginPath(); g.ellipse(cx, yOf(front), mouth * 0.95, h * 0.024, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = r.color;
  g.beginPath(); g.moveTo(cx - nose, yOf(front) + h * 0.008); g.lineTo(cx, yOf(front) - h * (shock ? 0.06 : 0.035)); g.lineTo(cx + nose, yOf(front) + h * 0.008); g.fill();

  // Heat on the side nearer the speedometer, fuel on the outer one.
  const heatX = cx - side * w * 0.38, fuelX = cx + side * w * 0.38, bar = w * 0.1;
  const yAt = (v) => h * lerp(FOOT, TOP, clamp(v, 0, 1)), full = yAt(0) - yAt(1);
  const fill = (x, v, color) => {
    g.fillStyle = EMPTY; g.fillRect(x - bar / 2, yAt(1), bar, full);
    g.fillStyle = color; g.fillRect(x - bar / 2, yAt(v), bar, yAt(0) - yAt(v));
  };
  fill(heatX, heat, heat > r.redLine ? HOT : WARM);
  g.fillStyle = 'rgba(255, 60, 30, 0.4)'; g.fillRect(heatX - bar / 2, yAt(1), bar, yAt(r.redLine) - yAt(1));
  g.fillStyle = OK; g.fillRect(heatX + side * bar * 0.62 - w * 0.012, yAt(r.redLine), w * 0.024, yAt(r.sweet) - yAt(r.redLine));
  if (r.vent) { g.strokeStyle = OK; g.lineWidth = w * 0.012; g.strokeRect(heatX - bar / 2, yAt(1), bar, full); }
  if (r.target != null) {
    const y = yAt(r.target), tip = heatX - side * bar * 0.6, tail = tip - side * w * 0.055;
    g.fillStyle = '#ffffff';
    g.beginPath(); g.moveTo(tip, y); g.lineTo(tail, y - h * 0.022); g.lineTo(tail, y + h * 0.022); g.fill();
  }
  fill(fuelX, r.fuel, r.fuel < LOW_FUEL ? HOT : INK);
  const size = h * 0.06;
  label('HEAT', heatX - side * -w * 0.015, h * 0.855, size, heat > r.redLine ? HOT : DIM);
  label('FUEL', fuelX - side * w * 0.015, h * 0.855, size, r.fuel < LOW_FUEL ? HOT : DIM);
  label(side < 0 ? 'L' : 'R', fuelX, h * 0.94, h * 0.085, INK);

  if (r.word) {
    const big = Math.min(h * 0.15, (w * 0.62) / (r.word.length * 0.58)), y = h * 0.42;
    g.fillStyle = HOT; g.fillRect(cx - w * 0.32, y - big * 0.65, w * 0.64, big * 1.3);
    label(r.word, cx, y + big * 0.05, big, '#1a0a04');
  }
}
