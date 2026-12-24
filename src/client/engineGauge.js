/**
 * The engine pictures on the cockpit's dashboard (dashboard.js): each of your engines from above, nozzle at
 * the foot, drawn to the shape and paint of the one that is fitted. One picture says how that engine is:
 *
 *   heat     the engine fills with glow from the nozzle up. The scale beside it has the green sweet spot, the
 *            red line and a white pointer at the heat the cooler holds
 *   vents    the slots over the hot end open and light green
 *   health   the outline goes green, amber, red, and the body cracks and chars
 *   running  a flame under the nozzle on afterburner, REV on reverse; dark, with OUT across it, after a flameout
 *   fuel     the bar on the outer side, over the letter; red when low
 */
import { PodFactory } from './podFactory.js';
import { clamp, lerp } from '../shared/utils.js';

const INK = '#ffcf8a', DIM = '#9c8060', HOT = '#ff5a36', WORN = '#ffb347', OK = '#9fdc6a';
const TOP = 0.12, FOOT = 0.84;       // where the intake lip and the nozzle sit, as shares of the picture's height
const FATTER = 1.35;                  // drawn stouter than it is, to have room to show things
const CRACKS = 7;
const LOW_FUEL = 0.15;

/** Green, amber once worn, red when close to giving out: the same steps as the race display. */
export const healthColor = (integrity) => (integrity < 0.35 ? HOT : integrity < 0.75 ? WORN : OK);

/** The same "random" numbers every time for a seed, so a crack stays where it is as it grows. */
export function seeded(seed) {
  let n = seed * 7919 + 13;
  return () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
}

/** The colour an engine glows at a heat: deep red, orange, then nearly white past the red line. */
function heatColor(heat, redLine) {
  const t = clamp(heat / Math.max(0.1, redLine), 0, 1.3);
  return `hsl(${lerp(4, 40, clamp(t * t, 0, 1)).toFixed(0)} 95% ${lerp(24, 56, clamp(t, 0, 1)) + (t > 1 ? 14 : 0)}%)`;
}

/**
 * What the picture shows, rounded to what can be seen, so it is only drawn again when it would change.
 * side: -1 left, 1 right.
 */
export function engineReading(engine, side, redLine, sweet, target, fuel, spec) {
  const pct = (v) => Math.round(clamp(v, 0, 1) * 100) / 100;
  return { side, redLine, sweet, target, spec, heat: pct(engine.heat), vent: Math.round(engine.flapPos * 8) / 8,
    health: Math.ceil(engine.integrity * 100) / 100, back: engine.reverser > 0.5, fuel: pct(fuel), burn: Math.round(engine.afterburner * 3) / 3, out: engine.flameout > 0 };
}
/** spec stands for itself by its engine and livery, which don't change in a race. */
export const readingKey = (r) => `${r.spec.engine.length}|${r.spec.engine.bodyRadius}|${r.spec.livery.base}|${r.redLine}|${r.sweet}|${r.target}|${r.heat}|${r.vent}|${r.health}|${r.fuel}|${r.burn}|${r.back}|${r.out}`;

export function drawEngine(g, w, h, r) {
  const { side, spec, heat, health } = r;
  const { profile, exit, back, front } = PodFactory.engineProfile(spec.engine);
  const scale = (h * (FOOT - TOP)) / (front - back);
  const cx = w / 2;
  const yOf = (x) => h * FOOT - (x - back) * scale;
  const yHeat = (v) => h * lerp(FOOT, TOP, clamp(v, 0, 1));
  const wide = scale * FATTER;

  // The body's outline: up one side from the nozzle, round the intake and down the other.
  const outer = profile.slice(1, 9);
  const shape = new Path2D();
  outer.forEach(([radius, x], i) => (i ? shape.lineTo(cx - radius * wide, yOf(x)) : shape.moveTo(cx - radius * wide, yOf(x))));
  [...outer].reverse().forEach(([radius, x]) => shape.lineTo(cx + radius * wide, yOf(x)));
  shape.closePath();

  // Afterburner.
  if (r.burn > 0) {
    const half = exit * wide * 0.8, y = h * FOOT, long = h * 0.17 * r.burn;
    const flame = g.createLinearGradient(0, y, 0, y + long);
    flame.addColorStop(0, '#fff3c4'); flame.addColorStop(0.4, '#ffb03a'); flame.addColorStop(1, 'rgba(255, 90, 40, 0)');
    g.fillStyle = flame;
    g.beginPath(); g.moveTo(cx - half, y); g.lineTo(cx + half, y); g.lineTo(cx, y + long); g.fill();
  }

  g.save();
  g.clip(shape);
  // Paint, rounded by shading, charring as it wears.
  g.fillStyle = r.out ? '#2b2622' : spec.livery.base;
  g.fillRect(0, 0, w, h);
  g.fillStyle = `rgba(14, 9, 6, ${(0.1 + 0.5 * (1 - health)).toFixed(2)})`;
  g.fillRect(0, 0, w, h);
  // Heat, from the nozzle up.
  if (!r.out) {
    const y = yHeat(heat), color = heatColor(heat, r.redLine);
    g.fillStyle = color;
    g.globalAlpha = 0.92;
    g.fillRect(0, y, w, h);
    g.globalAlpha = 1;
    g.fillStyle = '#fff2dc';
    g.fillRect(0, y - h * 0.006, w, h * 0.012);
  }
  const R = spec.engine.bodyRadius * wide;
  const round = g.createLinearGradient(cx - R * 1.1, 0, cx + R * 1.1, 0);
  round.addColorStop(0, 'rgba(0,0,0,0.6)'); round.addColorStop(0.35, 'rgba(255,255,255,0.14)'); round.addColorStop(1, 'rgba(0,0,0,0.6)');
  g.fillStyle = round;
  g.fillRect(0, 0, w, h);
  // The nozzle's bare metal and the joints round the body.
  g.fillStyle = 'rgba(20, 15, 12, 0.55)';
  g.fillRect(0, yOf(profile[2][1]), w, h);
  g.strokeStyle = 'rgba(0,0,0,0.5)';
  g.lineWidth = h * 0.007;
  for (const [, x] of [profile[2], profile[4], profile[5]]) { g.beginPath(); g.moveTo(0, yOf(x)); g.lineTo(w, yOf(x)); g.stroke(); }
  // Vents.
  for (let i = 0; i < 3; i++) {
    const y = yOf(profile[3][1]) - h * (0.03 + i * 0.047), half = R * 0.62;
    g.fillStyle = '#120d0a';
    g.fillRect(cx - half, y - h * 0.013, half * 2, h * 0.026);
    g.fillStyle = OK;
    g.fillRect(cx - half * r.vent, y - h * 0.009, half * 2 * r.vent, h * 0.018);
  }
  // Damage: one more crack for each step of wear, each a jagged line in from an edge.
  const random = seeded(side + 5);
  for (let i = 0; i < CRACKS; i++) {
    const from = random() < 0.5 ? -1 : 1, at = lerp(TOP + 0.08, FOOT - 0.1, ((i * 3) % CRACKS + random()) / CRACKS), turns = [random(), random(), random(), random()];
    if (1 - health < (i + 1) * 0.11) continue;
    let x = cx + from * R * 1.15, y = h * at;
    g.beginPath(); g.moveTo(x, y);
    for (const t of turns) { x -= from * R * (0.25 + 0.25 * t); y += h * 0.09 * (t - 0.45); g.lineTo(x, y); }
    g.strokeStyle = '#080504'; g.lineWidth = h * 0.02; g.stroke();
    g.strokeStyle = 'rgba(255, 150, 60, 0.55)'; g.lineWidth = h * 0.005; g.stroke();
  }
  g.restore();
  g.strokeStyle = r.out ? HOT : healthColor(health);
  g.lineWidth = h * 0.016;
  g.lineJoin = 'round';
  g.stroke(shape);

  // The intake's mouth, with the spinner or shock cone standing out of it.
  const mouth = spec.engine.intakeRadius * wide, shock = spec.engine.intake === 'shock cone', nose = mouth * (shock ? 0.56 : 0.36);
  g.fillStyle = '#120d0a';
  g.beginPath(); g.ellipse(cx, yOf(front), mouth * 0.95, h * 0.028, 0, 0, Math.PI * 2); g.fill(); g.stroke();
  const steel = g.createLinearGradient(cx - nose, 0, cx + nose, 0);
  steel.addColorStop(0, '#4d463e'); steel.addColorStop(0.35, '#d8cfc2'); steel.addColorStop(1, '#3a342e');
  g.fillStyle = steel;
  g.beginPath(); g.moveTo(cx - nose, yOf(front) + h * 0.008); g.lineTo(cx, yOf(front) - h * (shock ? 0.11 : 0.06)); g.lineTo(cx + nose, yOf(front) + h * 0.008); g.fill();

  // The heat scale, on the side nearer the speedometer.
  const sx = side < 0 ? w * 0.86 : w * 0.14;
  g.fillStyle = '#2b2119'; g.fillRect(sx - w * 0.02, yHeat(1), w * 0.04, yHeat(0) - yHeat(1));
  g.fillStyle = OK; g.fillRect(sx - w * 0.02, yHeat(r.redLine), w * 0.04, yHeat(r.sweet) - yHeat(r.redLine));
  g.fillStyle = HOT; g.fillRect(sx - w * 0.02, yHeat(1), w * 0.04, yHeat(r.redLine) - yHeat(1));
  g.fillStyle = '#fff2dc'; g.fillRect(sx - w * 0.045, yHeat(heat) - h * 0.008, w * 0.09, h * 0.016);
  if (r.target != null) {
    const y = yHeat(r.target), tip = sx - side * w * 0.03, tail = sx - side * w * 0.1;
    g.fillStyle = '#ffffff';
    g.beginPath(); g.moveTo(tip, y); g.lineTo(tail, y - h * 0.03); g.lineTo(tail, y + h * 0.03); g.fill();
  }

  // Fuel, on the outer side.
  const fx = w - sx;
  g.fillStyle = '#2b2119'; g.fillRect(fx - w * 0.035, yHeat(1), w * 0.07, yHeat(0) - yHeat(1));
  g.fillStyle = r.fuel < LOW_FUEL ? HOT : INK; g.fillRect(fx - w * 0.035, yHeat(r.fuel), w * 0.07, yHeat(0) - yHeat(r.fuel));

  const label = (text, x, y, size, color) => { g.fillStyle = color; g.font = `bold ${size}px Consolas, Menlo, monospace`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x, y); };
  label(side < 0 ? 'L' : 'R', w * (0.5 + side * 0.2), h * 0.93, h * 0.1, INK);
  label('HEAT', sx, h * 0.9, h * 0.05, DIM);
  label('FUEL', fx, h * 0.9, h * 0.05, DIM);
  if (r.back && !r.out) label('REV', cx, h * 0.93, h * 0.1, WORN);
  if (r.out) { g.fillStyle = '#14100c'; g.fillRect(cx - w * 0.2, h * 0.36, w * 0.4, h * 0.15); label('OUT', cx, h * 0.44, h * 0.13, HOT); }
}
