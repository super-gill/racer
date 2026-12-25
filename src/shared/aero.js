/**
 * Aerodynamics, kept light: drag (in physics.js, with the build's drag from podBuild.js), plus the
 * air other pods leave behind them, and air brakes.
 *
 * - Slipstream (drafting): a pod moving fast drags a pocket of slow air behind it. Tuck in behind
 *   one and your drag drops, so you go faster for the same thrust and can slingshot past. It reaches a
 *   long way back (tuning.slipLength) and spreads out as it goes.
 * - Jet wash: each running engine blows a narrow core of hot exhaust straight back, hottest close up
 *   and with the afterburner lit. An intake in that core swallows hot air and the engine heats up.
 *   So the best tow is a little to one side: in the slipstream, out of the jet core.
 * - Compressor stall: right up close (tuning.stallRange), an intake gulping that hot, thin air can
 *   stall: the engine coughs and loses most of its push for a moment, with a bang and a belch of
 *   flame. Smoke from a damaged pod ahead is worse: it stalls engines more often, and from further back.
 *   Each engine stalls on its own, so a stall twitches the pod a little.
 * - Air brakes: big flaps on the engines that fan out when you brake (a lever in reverse). They add
 *   some drag on top of the reversers, the same on both engines, so that never turns the pod. A controller's
 *   triggers open one engine's on their own: that side drags, and the pod swings round it (physics.js, brakeSpin)
 *   with both engines, and the afterburner, still at full. They also flick open on the inside engine in a hard
 *   turn, but that is only for show (client/podView.js).
 *
 * updateAero runs once a step for the whole field, before the physics: it sets each pod's pod.draft and
 * each engine's wash, smoke and stall. physics.js reads them. Every number is in tuning.js (group Aero).
 * How strongly a pod feels each effect is part of its build (podBuild.js: drag, draft, washHeat, stall,
 * airBrake), so a parts catalogue can change them.
 *
 * Shared by the browser (solo) and the Node host (LAN), so it is the same for everyone.
 */
import { tuning } from './tuning.js';
import { clamp, wrapAngle } from './utils.js';
import { buildOf } from './podBuild.js';
import { emit } from './events.js';

const ENGINES = ['engineL', 'engineR'];
const SIDES = [-1, 1];                     // left engine, right engine (the pod's right is +)

/**
 * Where a pod's engines sit, in pod space (forward along the heading, sideways to the right), from its
 * Workshop spec (the same layout as the 3D model, client/podFactory.js): the engine pair sits ahead of
 * the middle, so the nozzles are near the pod's centre and the intakes at its nose.
 */
function engineLayout(pod) {
  const e = pod.spec?.engine ?? {}, c = pod.spec?.cockpit ?? {};
  const centre = (c.distance ?? 7) * 0.4, half = (e.length ?? 5) / 2;
  return { nozzle: centre - half, intake: centre + half, spacing: e.spacing ?? 1.9 };
}

/** How hot and strong an engine's exhaust is: a little at idle, more with revs, much more lit, and dirtier from some nozzles (build.wake). 0 when it isn't running. */
function jetPower(pod, engine) {
  if (pod.fuel <= 0 || engine.flameout > 0 || pod.dnf || engine.reverser > 0.5) return 0;
  return (0.3 + 0.7 * engine.power + tuning.washAfterburner * engine.afterburner) * buildOf(pod).wake;
}

/** Smoke pouring out of a damaged engine (and its side of the cockpit), 0 to 1. Starts below 75% condition, as on screen. */
function smokiness(pod, engine) {
  const worn = (integrity) => clamp((0.75 - integrity) / 0.75, 0, 1);
  return Math.max(worn(engine.integrity), 0.6 * worn(pod.components.cockpit.integrity));
}

/** Gaussian falloff across a plume: 1 on its centreline, about 0.37 at one width out. */
const across = (lateral, width) => Math.exp(-((lateral / width) ** 2));

/** Can this pod make or feel wash: racing, and on the same level (a pod in the air flies over it). */
const sameLevel = (a, b) => Math.abs(a.z - b.z) < 3;

/** Clears a pod's aero state (on the grid, after a wreck). */
export function clearAero(pod) {
  pod.draft = 0;
  pod.airBrake = 0;
  for (const key of ENGINES) {
    const e = pod.components[key];
    e.wash = 0; e.smoke = 0; e.stall = 0; e.stallRest = 0;
  }
}

/**
 * One step of aero for the whole field: slipstream, jet wash, smoke and stalls.
 * canStall: false on the grid during the countdown.
 */
export function updateAero(field, dt, canStall = true) {
  const T = tuning;
  for (const pod of field) {
    pod.draft = 0;
    for (const key of ENGINES) { const e = pod.components[key]; e.wash = 0; e.smoke = 0; e.stallRisk = 0; }
  }
  for (const pod of field) {
    if (pod.state !== 'racing') continue;
    const fx = Math.cos(pod.heading), fy = Math.sin(pod.heading);
    const mine = engineLayout(pod);
    // The follower's intakes, and its nose (where it meets the slipstream).
    const intakes = SIDES.map((s) => ({ x: pod.x + fx * mine.intake - fy * s * mine.spacing, y: pod.y + fy * mine.intake + fx * s * mine.spacing }));
    const noseX = pod.x + fx * mine.intake, noseY = pod.y + fy * mine.intake;
    for (const lead of field) {
      if (lead === pod || lead.state !== 'racing' || !sameLevel(lead, pod)) continue;
      const lx = Math.cos(lead.heading), ly = Math.sin(lead.heading);
      const theirs = engineLayout(lead);
      const tailX = lead.x + lx * theirs.nozzle, tailY = lead.y + ly * theirs.nozzle;

      // Slipstream: from the middle of the leader's engines, back along its heading.
      const dx = noseX - tailX, dy = noseY - tailY;
      const behind = -(dx * lx + dy * ly);
      if (behind <= 0 || behind > T.slipLength) continue;
      const moving = clamp((lead.speed - T.slipMinSpeed) / T.slipFullSpeed, 0, 1);
      const lateral = dx * -ly + dy * lx;
      const slip = moving * (1 - behind / T.slipLength) * across(lateral, T.slipWidth + T.slipSpread * behind);
      pod.draft = Math.max(pod.draft, slip);

      // Jet wash and smoke: each of the leader's engines into each of the follower's intakes.
      for (let j = 0; j < 2; j++) {
        const jet = lead.components[ENGINES[j]];
        const power = jetPower(lead, jet), smoke = smokiness(lead, jet);
        if (power <= 0 && smoke <= 0) continue;
        const nx = tailX - ly * SIDES[j] * theirs.spacing, ny = tailY + lx * SIDES[j] * theirs.spacing;
        for (let i = 0; i < 2; i++) {
          const ex = intakes[i].x - nx, ey = intakes[i].y - ny;
          const back = -(ex * lx + ey * ly);
          if (back <= 0) continue;
          const core = across(ex * -ly + ey * lx, T.washWidth + T.washSpread * back);
          const engine = pod.components[ENGINES[i]];
          const hot = power * core * Math.exp(-back / T.washLength);
          const sooty = smoke * core * Math.exp(-back / (T.washLength * T.smokeReach));
          engine.wash = Math.min(1, engine.wash + hot * Math.min(1, moving + 0.3));
          engine.smoke = Math.min(1, engine.smoke + sooty);
          // Stall risk: only right up close (further back for smoke). Closer than stallNearest it is what it is there,
          // so tucked in with your engines beside somebody's cockpit is a gamble, but no worse a one.
          const near = Math.max(back, T.stallNearest), coreThere = across(ex * -ly + ey * lx, T.washWidth + T.washSpread * near);
          const reach = (range) => coreThere * Math.exp(-near / (T.washLength * range)) * clamp(1 - near / (T.stallRange * range), 0, 1);
          engine.stallRisk += power * reach(1) + T.smokeStall * smoke * reach(T.smokeReach);
        }
      }
    }
  }
  // Stalls: each engine rolls its own dice, so they cough one at a time. One that has just coughed runs clean for a
  // moment: a stall twitches the pod, but several on the same side in a row would swing it right round.
  for (const pod of field) {
    const build = buildOf(pod);
    ENGINES.forEach((key) => {
      const engine = pod.components[key];
      engine.stall = Math.max(0, (engine.stall ?? 0) - dt);
      engine.stallRest = Math.max(0, (engine.stallRest ?? 0) - dt);
      const risk = engine.stallRisk - T.stallThreshold;
      if (!canStall || pod.state !== 'racing' || engine.stallRest > 0 || risk <= 0 || engine.flameout > 0) return;
      if (Math.random() < T.stallRate * risk * build.stall * dt) {
        engine.stall = T.stallTime;
        engine.stallRest = T.stallTime + T.stallRest;
        emit('stall', { pod, engine: key, smoke: engine.smoke > engine.wash });
      }
    });
  }
}

/** Drag multiplier from the slipstream the pod is sitting in (1 = clean air). */
export const draftDrag = (pod) => 1 - tuning.draftDrag * clamp((pod.draft ?? 0) * buildOf(pod).draft, 0, 1);

/** Extra heat per second an engine picks up from swallowing hot wash. */
export const washHeat = (pod, engine) => tuning.washHeat * (engine.wash ?? 0) * buildOf(pod).washHeat;

/** Thrust multiplier for an engine that is stalling (1 when it isn't). */
export const stallThrust = (engine) => ((engine.stall ?? 0) > 0 ? 1 - tuning.stallLoss : 1);

/**
 * Moves the air brakes for one step. They open with the levers in reverse (either lever: braking
 * on one engine is still braking) or while the air brake button or the slide catch is held, quicker to open than to close.
 * Each engine has its own, and brakeL / brakeR (0 to 1) open that one as far as asked.
 * controls: { left, right, airBrake, slideCatch, brakeL, brakeR }.
 */
export function updateAirBrakes(pod, controls, dt) {
  const both = controls.airBrake || controls.slideCatch ? 1 : clamp(-Math.min(controls.left, controls.right) * 3, 0, 1);
  // Heavy slab or clamshell brakes swing slower than light petals (build.airBrakeRate, parts.js).
  const swing = (engine, own = 0) => {
    const want = Math.max(both, own);
    const rate = (want > engine.airBrake ? tuning.airBrakeOpen : tuning.airBrakeClose) * buildOf(pod).airBrakeRate;
    engine.airBrake = clamp(engine.airBrake + clamp(want - engine.airBrake, -rate * dt, rate * dt), 0, 1);
  };
  swing(pod.components.engineL, controls.brakeL);
  swing(pod.components.engineR, controls.brakeR);
}

/** Can this pod's air brakes straighten it? Not without any fitted: then the button only centres the controls. */
export const canCatch = (pod) => buildOf(pod).airBrake > 0;

/**
 * Slide catch: while the player holds the button, the crew chief's trick of fanning each petal just
 * enough to push the tail back in line. Returns the turning push (rad/s per second): against the spin,
 * and towards the way the pod is travelling. It needs air going past and the brakes actually open, and
 * bigger brakes do it harder. The price is the brakes' drag (airBrakeDrag); the engines keep their thrust.
 */
export function slideCatchTurn(pod, controls) {
  if (!controls.slideCatch) return 0;
  const bite = pod.airBrake * buildOf(pod).airBrake * clamp(pod.speed / tuning.catchFullSpeed, 0, 1);
  if (bite <= 0) return 0;
  const slip = wrapAngle(Math.atan2(pod.vy, pod.vx) - pod.heading);
  return bite * (tuning.catchStraighten * Math.sin(slip) - tuning.catchDamping * pod.angVel);
}

/** Drag multiplier from open air brakes (1 when shut). One engine's alone are half of it. */
export const airBrakeDrag = (pod) => 1 + tuning.airBrakeDrag * pod.airBrake * buildOf(pod).airBrake;
