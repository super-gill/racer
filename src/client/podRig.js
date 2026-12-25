/**
 * Pod rig: makes a pod look like two barely tethered jet engines hauling a cockpit behind them.
 *
 * Visual only. It reads the pod's simulation state (speed, turn, thrust per engine, parts shoved out of place) and never writes
 * to it, so handling, races and LAN play are unaffected.
 *
 * Each engine and the cockpit hangs on a soft spring around its rest place in the pod, and feels the
 * pod's motion the way a loose part would: it lags when the pod accelerates, flings outward in turns
 * and whips round when a turn starts or stops. On top of that:
 *   - each engine pulls forward with its own thrust, so a stronger engine surges ahead and a
 *     flamed out one drops back
 *   - the engines buck, shudder and kick at high revs, much harder with the afterburner lit
 *   - the cables limit how far apart the parts can drift: they go taut and yank the cockpit along
 *     under power, and droop and swing when it eases off. Struts and bars hold their length
 *   - the cockpit turns to face its tow point and leans into its swing
 *   - in a hard turn the engine pair rolls round the line down the pod's middle, outside engine on top, which
 *     twists the cables and rolls the cockpit after it, less and later. The engines still point along their thrust
 *
 * On top of the springs, a part another pod has shoved out of its place is drawn where the simulation has it
 * (podGive.js), and the springs start from there.
 *
 * Close beside another pod the parts swing less, so they don't swing into it (makeRoom).
 *
 * Whatever still reaches the ground is held up at it (groundTouch.js), and jolts.
 *
 * Strength is set by tuning values: Visual > Pod sway, Engine shake and Turn roll.
 */
import * as THREE from 'three';
import { tuning } from '../shared/tuning.js';
import { clamp, randRange } from '../shared/utils.js';
import { offsetOf } from '../shared/podGive.js';
import { podBars, barGap, podShape } from '../shared/podShape.js';
import { GroundTouch } from './groundTouch.js';

const STEP = 1 / 120;            // fixed substep, so the springs behave the same at any frame rate
const MAX_STEPS = 10;
const TELEPORT = 25;             // a jump bigger than this in one frame is a respawn, not motion

// Springs: stiffness k and damping c. Low damping keeps them lively and bouncy.
const COCKPIT = { k: 26, c: 3.2, inertia: 1.0, maxX: 2.2, maxZ: 2.6, maxY: 1.0 };
const ENGINE = { k: 60, c: 8, inertia: 0.45, maxX: 0.9, maxZ: 0.55, maxY: 0.7 };
const HAUL = 24;                 // forward pull per unit of engine thrust
const YAW = { k: 40, c: 4.5 }, ROLL = { k: 32, c: 3.5 }, PITCH = { k: 45, c: 5 };
// Engines stay pointed along their thrust: a stiff, well damped yaw that can only twist a few degrees.
const ENGINE_YAW = { k: 90, c: 14, max: 0.14 }, ENGINE_ROLL_MAX = 0.4, ENGINE_PITCH_MAX = 0.15;
const NOSE_UP = 0.12, NOSE_UP_MAX = 0.045;   // radians the nose lifts for each unit of thrust just gained, and at most

// Roll of the engine pair in a turn. At Turn roll 1 the hardest turns stack the engines one over the other.
const HARD_TURN = 75;            // sideways pull (turn rate x speed, units/s²) that gets the whole roll
const PAIR_ROLL = { k: 38, c: 8.5 }, COCKPIT_TWIST = { k: 24, c: 6 };
const COCKPIT_TWIST_SHARE = 0.5; // how much of the pair's roll the twisted cables pass on to the cockpit
const GROUND_GAP = 0.2;          // air kept under the lower engine: the pod rises as it rolls if it has to
const HOPS = 7;                  // jolts a second for a part scraping along the ground at 60 units/s

// Constraint stiffness: what share of a cable correction the cockpit takes (the rest goes to the engine).
const COCKPIT_SHARE = 0.68;
const CABLE_SLACK = 1.035;       // matches the cable length in podFactory

// How much of the gap to a pod close by the engines and the cockpit may swing into, so that what is drawn doesn't end up
// inside it. Its own parts get the same, so together they about use the gap up. TIGHT is left when they touch.
const GAP_SHARE = { engine: 0.4, cockpit: 0.6 }, TIGHT = 0.1;
const CLOSE = 20;                // pods further apart than this (middle to middle) don't matter

// Coming up to a pod lying on the ground, this long before (seconds), the engine pair rolls level: rolled into a turn, the low engine would plough through it.
const LEVEL_EARLY = 0.25;
function overSoon(pod, downed) {
  if (pod.state !== 'racing' || downed.state !== 'dead') return false;
  // The nearest it comes in that time, going the way it is.
  const dx = downed.x - pod.x, dy = downed.y - pod.y, vx = pod.vx - downed.vx, vy = pod.vy - downed.vy;
  const when = clamp((dx * vx + dy * vy) / (vx * vx + vy * vy || 1), 0, LEVEL_EARLY);
  return Math.hypot(dx - vx * when, dy - vy * when) < podShape(pod.spec).reach + podShape(downed.spec).reach;
}

/**
 * Tells each pod's rig how far its parts can swing before they reach another pod (podShape.js). Once a frame, before
 * the pods are drawn, and whether to stay level to clear one on the ground. views: the PodViews.
 */
export function makeRoom(views) {
  const all = [...views].map(({ pod, rig }) => { rig.room = [Infinity, Infinity, Infinity]; rig.level = false; return { pod, rig, bars: null }; });
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const a = all[i], b = all[j];
    if (overSoon(a.pod, b.pod)) a.rig.level = true;
    if (overSoon(b.pod, a.pod)) b.rig.level = true;
    if (a.pod.state === 'crashed' || b.pod.state === 'crashed' || Math.hypot(a.pod.x - b.pod.x, a.pod.y - b.pod.y) > CLOSE || Math.abs(a.pod.z - b.pod.z) > 3) continue;
    for (const one of [a, b]) one.bars ??= podBars(one.pod).filter((bar) => bar.part !== 'coupling');     // engines, then the cockpit, as the rig has them
    a.bars.forEach((p, k) => b.bars.forEach((q, l) => {
      const gap = Math.max(0, barGap(p, q));
      const room = (m) => TIGHT + gap * (m < 2 ? GAP_SHARE.engine : GAP_SHARE.cockpit);
      a.rig.room[k] = Math.min(a.rig.room[k], room(k));
      b.rig.room[l] = Math.min(b.rig.room[l], room(l));
    }));
  }
}

/** The simulation's names for the engines and the cockpit, in the rig's order. */
const PARTS = ['engineL', 'engineR', 'cockpit'];

/** Both engines getting all the fuel they want (see splutter.js). */
const FED = [{ cut: 0, surge: 0 }, { cut: 0, surge: 0 }];

const newPiece = () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
  yaw: 0, yawV: 0, roll: 0, rollV: 0, pitch: 0, pitchV: 0,
  phase: [Math.random() * 100, Math.random() * 100, Math.random() * 100, Math.random() * 100] });

export class PodRig {
  /** model: the Pod Factory model. */
  constructor(model) {
    this.model = model;
    this.engineBase = model.engines.map((e) => e.base.clone());
    this.cockpitBase = model.cockpitBase.clone();
    this.atRest = [...this.engineBase, this.cockpitBase].map((base) => base.z);
    // Rest gaps between part centres, for the cable limits.
    const drop = tuning.hoverHeight * 0.2;     // the cockpit hangs a little lower than the engines
    const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z, b === this.cockpitBase ? drop : 0);
    this.tetherRest = this.engineBase.map((b) => gap(b, this.cockpitBase));
    this.couplingRest = gap(this.engineBase[0], this.engineBase[1]);
    this.tetherFlexible = model.linkList.some((l) => l.kind === 'tether' && l.flexible);
    const coupling = model.linkList.find((l) => l.kind === 'coupling');
    this.coupling = coupling ? (coupling.flexible ? 'cable' : 'bar') : 'none';
    /** How far each engine and the cockpit may swing sideways and along (makeRoom). */
    this.room = [Infinity, Infinity, Infinity];
    /** Over a pod lying on the ground, or about to be: it doesn't roll into the turn (makeRoom). */
    this.level = false;
    this.ground = new GroundTouch(model);
    /** The pod is over plain ground, not on a ramp, which its model follows. Set before each update. */
    this.overGround = true;
    this.reset();
  }

  reset() {
    this.engines = [newPiece(), newPiece()];
    this.cockpit = newPiece();
    this.prev = null;
    this.accF = this.accR = this.alpha = 0;
    this.turnRoll = { angle: 0, v: 0 };        // the engine pair, on top of the body's own bank
    this.twist = { angle: 0, v: 0 };           // the cockpit, following it
    this.time = 0;
    this.whip = this.model.linkList.map(() => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }));
  }

  /**
   * Runs once per rendered frame, after the pod's root is placed.
   * baseY: [left engine, right engine, cockpit] hover heights including bob. The body's bank counts towards the roll.
   * starved: what running out of fuel does to each engine's pull (splutter.js); left out, nothing.
   */
  update(pod, dt, baseY, starved = FED) {
    [...this.engineBase, this.cockpitBase].forEach((base, i) => { base.z = this.atRest[i] + offsetOf(pod, PARTS[i]); });
    if (dt <= 0) return this.apply(baseY);
    const sway = tuning.podSway, shake = tuning.engineShake;

    // How the pod frame is moving: forward and sideways acceleration, and angular acceleration.
    const prev = this.prev;
    if (!prev || Math.hypot(pod.x - prev.x, pod.y - prev.y) > TELEPORT) {
      if (prev) this.reset();
      this.prev = { x: pod.x, y: pod.y, vx: pod.vx, vy: pod.vy, angVel: pod.angVel };
      return this.apply(baseY);
    }
    const ax = (pod.vx - prev.vx) / dt, ay = (pod.vy - prev.vy) / dt;
    const fx = Math.cos(pod.heading), fy = Math.sin(pod.heading);
    // Smoothed a little: the simulation steps at a fixed rate, so frames can see zero or two steps.
    const s = 1 - Math.exp(-25 * dt);
    this.accF += (clamp(ax * fx + ay * fy, -250, 250) - this.accF) * s;
    this.accR += (clamp(-ax * fy + ay * fx, -250, 250) - this.accR) * s;
    this.alpha += (clamp((pod.angVel - prev.angVel) / dt, -40, 40) - this.alpha) * s;
    Object.assign(prev, { x: pod.x, y: pod.y, vx: pod.vx, vy: pod.vy, angVel: pod.angVel });

    const sim = [pod.components.engineL, pod.components.engineR];
    const running = pod.state === 'racing';
    const steps = Math.min(MAX_STEPS, Math.ceil(dt / STEP));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      this.time += h;
      this.engines.forEach((piece, e) => this.stepEngine(piece, this.engineBase[e], sim[e], pod, h, sway, shake, running, starved[e]));
      this.stepCockpit(pod, h, sway);
      this.stepTurnRoll(pod, h);
      this.applyLimits(baseY);
    }
    this.stepCables(pod, dt, sway);
    if (running) this.scrapeJolts(pod, dt);
    this.apply(baseY);
  }

  /** Pseudo forces a loose part feels in the moving pod frame, at local point (rx, rz) moving at (ux, uz). */
  frameForce(pod, rx, rz, ux, uz, inertia, sway) {
    const w = pod.angVel, a = this.alpha;
    return [
      (-this.accF * inertia + w * w * rx + a * rz + 2 * w * uz) * sway,
      (-this.accR * inertia + w * w * rz - a * rx - 2 * w * ux) * sway,
    ];
  }

  stepEngine(p, base, engine, pod, h, sway, shake, running, { cut, surge }) {
    const K = ENGINE;
    const [px, pz] = this.frameForce(pod, base.x + p.x, base.z + p.z, p.vx, p.vz, K.inertia, sway);
    // An engine cutting out drops back on its cables, and lunges as it catches.
    const thrust = (running ? engine.thrust * (1 - cut) : 0) + 0.7 * surge;
    // Revs and afterburner drive the shaking. Smooth wandering noise plus random kicks.
    const lit = engine.afterburner;
    const revs = running && engine.flameout <= 0 ? engine.power : 0;
    const fury = shake * (revs * revs * (1 + 0.9 * lit) + (engine.flameout > 0 ? 0.6 : 0) + 0.5 * surge);
    const t = this.time, ph = p.phase;
    const wander = (k, f) => Math.sin(t * f + ph[k]) * 0.6 + Math.sin(t * f * 2.7 + ph[k] * 1.7) * 0.4;
    let kx = 0, ky = 0, kz = 0, kyaw = 0;
    if (fury > 0.05 && Math.random() < fury * 1.2 * h) {      // a buck: a few a second at full afterburner
      kx = (Math.random() - 0.3) * 2.5 * fury;
      ky = (Math.random() - 0.4) * 3 * fury;
      kz = (Math.random() - 0.5) * 2 * fury;
      kyaw = (Math.random() - 0.5) * 0.5 * fury;
    }
    const buzz = () => (Math.random() - 0.5) * fury * 22;     // high-frequency shudder
    p.vx += (-K.k * p.x - K.c * p.vx + px + thrust * HAUL * sway + K.k * 0.12 * fury * wander(0, 3.1) + buzz()) * h + kx;
    p.vz += (-K.k * p.z - K.c * p.vz + pz + K.k * 0.08 * fury * wander(1, 2.3) + buzz()) * h + kz;
    p.vy += (-K.k * (p.y - 0.25 * lit * sway) - K.c * p.vy + K.k * 0.18 * fury * wander(2, 3.7) + buzz() * 0.6) * h + ky;
    p.x += p.vx * h; p.y += p.vy * h; p.z += p.vz * h;

    // Yaw leads into turns and lags when the turn rate changes; roll leans into the corner.
    const yawTarget = (pod.angVel * 0.06 + 0.02 * fury * wander(3, 1.9)) * sway;
    p.yawV += (-ENGINE_YAW.k * (p.yaw - yawTarget) - ENGINE_YAW.c * p.yawV - this.alpha * 0.03 * sway) * h + kyaw;
    p.yaw += p.yawV * h;
    if (Math.abs(p.yaw) > ENGINE_YAW.max) { p.yaw = Math.sign(p.yaw) * ENGINE_YAW.max; p.yawV *= -0.2; }
    // Each engine also rolls about its own length: a slow wallow, and a twist against its own turbine as it winds
    // up or down. The two turn opposite ways, so they never roll together.
    const hand = Math.sign(base.z) || 1;
    p.wound = (p.wound ?? thrust) + (thrust - (p.wound ?? thrust)) * Math.min(1, 2.5 * h);
    const wallow = tuning.engineRoll * (0.16 * (0.35 + 0.65 * revs) * wander(1, 1.15) - hand * 0.3 * (thrust - p.wound));
    const rollTarget = clamp(this.accR * 0.004, -0.4, 0.4) * sway + 0.12 * fury * wander(0, 2.9) + wallow;
    p.rollV += (-ROLL.k * (p.roll - rollTarget) - ROLL.c * p.rollV + buzz() * 0.4) * h - kz * 0.25;
    p.roll = clamp(p.roll + p.rollV * h, -ENGINE_ROLL_MAX, ENGINE_ROLL_MAX);
    // Level at a steady speed. The nose lifts for a moment as the engine picks up or the afterburner lights.
    const pitchTarget = clamp((thrust - p.wound) * NOSE_UP, 0, NOSE_UP_MAX) * sway + 0.025 * fury * wander(2, 2.1);
    p.pitchV += (-PITCH.k * (p.pitch - pitchTarget) - PITCH.c * p.pitchV) * h + ky * 0.15;
    p.pitch = clamp(p.pitch + p.pitchV * h, -ENGINE_PITCH_MAX, ENGINE_PITCH_MAX);
  }

  /** A piece (0 left engine, 1 right engine, 2 cockpit) hits the ground: it is knocked back and out of line. */
  knock(i, strength) {
    const p = i < 2 ? this.engines[i] : this.cockpit, k = strength * tuning.podSway;
    p.vx -= 5 * k;
    p.vz += (Math.random() - 0.5) * 8 * k;
    p.rollV += (Math.random() - 0.5) * 6 * k;
    p.pitchV += (Math.random() - 0.3) * 3 * k;
  }

  /** Parts dragging along the ground catch on it: they skip and twist, so a long scrape comes and goes. */
  scrapeJolts(pod, dt) {
    this.ground.touch.forEach(({ depth }, i) => {
      if (!depth || Math.random() > HOPS * dt * Math.min(1.5, pod.speed / 60)) return;
      const p = i < 2 ? this.engines[i] : this.cockpit, k = tuning.podSway * (0.5 + Math.min(0.5, depth));
      p.vy += randRange(1, 3.5) * k;
      p.rollV += randRange(-1.5, 1.5) * k;
      p.pitchV += randRange(-0.6, 0.6) * k;
    });
  }

  /** Another pod came down on this one: everything is pushed down, and springs back. */
  press(strength) {
    for (const p of [...this.engines, this.cockpit]) p.vy -= 9 * Math.min(1.5, strength) * tuning.podSway;
  }

  stepCockpit(pod, h, sway) {
    const p = this.cockpit, K = COCKPIT, base = this.cockpitBase;
    const [px, pz] = this.frameForce(pod, base.x + p.x, base.z + p.z, p.vx, p.vz, K.inertia, sway);
    p.vx += (-K.k * p.x - K.c * p.vx + px) * h;
    p.vz += (-K.k * p.z - K.c * p.vz + pz) * h;
    p.vy += (-K.k * p.y - K.c * p.vy) * h;
    p.x += p.vx * h; p.y += p.vy * h; p.z += p.vz * h;
    // Face the tow point (between the engines) and lean into the swing like a hanging weight.
    const [l, r] = this.engines, [bl, br] = this.engineBase;
    const towX = (bl.x + l.x + br.x + r.x) / 2 - (base.x + p.x);
    const towZ = (bl.z + l.z + br.z + r.z) / 2 - (base.z + p.z);
    const yawTarget = Math.atan2(towZ, towX);
    p.yawV += (-YAW.k * (p.yaw - yawTarget) - YAW.c * p.yawV) * h;
    p.yaw += p.yawV * h;
    const rollTarget = clamp(-p.z * 0.16 - p.vz * 0.03, -0.5, 0.5);
    p.rollV += (-ROLL.k * (p.roll - rollTarget) - ROLL.c * p.rollV) * h;
    p.roll += p.rollV * h;
    const pitchTarget = clamp(-p.vx * 0.02 + p.vy * 0.04, -0.2, 0.2);
    p.pitchV += (-PITCH.k * (p.pitch - pitchTarget) - PITCH.c * p.pitchV) * h;
    p.pitch += p.pitchV * h;
  }

  /** Rolls the engine pair into the turn, and the cockpit after it. */
  stepTurnRoll(pod, h) {
    const hard = this.level ? 0 : clamp(pod.angVel * pod.speed / HARD_TURN, -1, 1);
    const want = tuning.turnRoll * hard * Math.PI / 2, bank = this.model.body.rotation.x;
    // The bank the whole body already has is part of the roll, not added to it.
    const target = want * bank > 0 ? Math.sign(want) * Math.max(0, Math.abs(want) - Math.abs(bank)) : want;
    follow(this.turnRoll, target, PAIR_ROLL, h);
    follow(this.twist, this.turnRoll.angle * COCKPIT_TWIST_SHARE, COCKPIT_TWIST, h);
  }

  /** How far the pod must rise to keep the lower engine off the ground when the pair is rolled this far. */
  riseFor(roll, height) {
    const drop = this.engineBase[1].z * Math.abs(Math.sin(roll));
    return Math.max(0, drop - Math.max(0, height - this.ground.engineReach - GROUND_GAP));
  }

  /** Keeps parts within reach: soft bounds on each spring, then the cables and struts. */
  applyLimits(baseY) {
    const bound = (p, K, room) => {
      const lim = (key, vKey, max) => {
        if (Math.abs(p[key]) > max) { p[key] = Math.sign(p[key]) * max; if (p[vKey] * p[key] > 0) p[vKey] *= -0.3; }
      };
      lim('x', 'vx', Math.min(K.maxX, room)); lim('z', 'vz', Math.min(K.maxZ, room)); lim('y', 'vy', K.maxY);
    };
    this.engines.forEach((p, e) => bound(p, ENGINE, this.room[e]));
    bound(this.cockpit, COCKPIT, this.room[2]);

    const c = this.cockpit, cb = this.cockpitBase;
    this.engines.forEach((p, e) => {
      const b = this.engineBase[e];
      const rest = this.tetherRest[e];
      link(p, b, baseY[e], c, cb, baseY[2], this.tetherFlexible ? rest * CABLE_SLACK : rest, !this.tetherFlexible, 1 - COCKPIT_SHARE);
    });
    if (this.coupling !== 'none') {
      const [l, r] = this.engines, [bl, br] = this.engineBase;
      link(l, bl, baseY[0], r, br, baseY[1], this.coupling === 'cable' ? this.couplingRest * CABLE_SLACK : this.couplingRest,
        this.coupling === 'bar', 0.5);
    }
  }

  /** Bends each cable's slack with the pod's motion, so it swings out in turns and whips when yanked. */
  stepCables(pod, dt, sway) {
    const out = new THREE.Vector3(-this.accF * 0.03 * sway, -1, -this.accR * 0.03 * sway).normalize();
    this.model.linkList.forEach((link, i) => {
      if (!link.flexible) return;
      link.sagDir.copy(out);
      // A little flutter from the engine wash, more with speed.
      const w = this.whip[i], k = 70, damping = 5;
      const flutter = Math.min(pod.speed / 100, 1.3) * 0.12 * sway;
      w.vy += (-k * w.y - damping * w.vy) * dt + (Math.random() - 0.5) * flutter * 20 * dt;
      w.vz += (-k * w.z - damping * w.vz) * dt + (Math.random() - 0.5) * flutter * 20 * dt;
      w.y += w.vy * dt; w.z += w.vz * dt;
      link.sagExtra.set(0, w.y, w.z);
    });
  }

  /** Moves the model's parts to match the rig. */
  apply(baseY) {
    const m = this.model;
    const roll = this.turnRoll.angle, twist = this.twist.angle, bank = m.body.rotation.x;
    // Everything turns round a line down the middle of the pod, at the engines' height.
    const axis = (baseY[0] + baseY[1]) / 2;
    const rise = Math.max(0, this.riseFor(bank + roll, axis) - this.riseFor(bank, axis));
    const place = (group, x, y, z, angle) => {
      const c = Math.cos(angle), s = Math.sin(angle), up = y - axis;
      group.position.set(x, axis + rise + up * c - z * s, up * s + z * c);
    };
    m.engines.forEach((visual, e) => {
      const p = this.engines[e], b = this.engineBase[e];
      place(visual.group, b.x + p.x, baseY[e] + p.y, b.z + p.z, roll);
      visual.group.rotation.set(p.roll + roll, -p.yaw, p.pitch);
    });
    const c = this.cockpit, cb = this.cockpitBase;
    place(m.cockpit, cb.x + c.x, baseY[2] + c.y, cb.z + c.z, twist);
    m.cockpit.rotation.set(c.roll + twist, -c.yaw, c.pitch);
    if (this.overGround) this.ground.settle(); else this.ground.none();
    m.updateLinks();
  }
}

/** One step of an angle on a damped spring towards target. */
function follow(p, target, { k, c }, h) {
  p.v += (k * (target - p.angle) - c * p.v) * h;
  p.angle += p.v * h;
}

/**
 * Holds two parts at most maxLen apart (or exactly, for rigid links), sharing the correction:
 * part a moves by shareA of it, part b by the rest. Kills the separating speed, which is the yank.
 */
function link(a, baseA, yA, b, baseB, yB, maxLen, rigid, shareA) {
  const dx = (baseB.x + b.x) - (baseA.x + a.x);
  const dy = (yB + b.y) - (yA + a.y);
  const dz = (baseB.z + b.z) - (baseA.z + a.z);
  const len = Math.hypot(dx, dy, dz) || 1;
  if (!rigid && len <= maxLen) return;
  const err = len - maxLen;
  const nx = dx / len, ny = dy / len, nz = dz / len;
  const shareB = 1 - shareA;
  a.x += nx * err * shareA; a.y += ny * err * shareA; a.z += nz * err * shareA;
  b.x -= nx * err * shareB; b.y -= ny * err * shareB; b.z -= nz * err * shareB;
  const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny + (b.vz - a.vz) * nz;
  if (rigid || rel > 0) {
    a.vx += nx * rel * shareA; a.vy += ny * rel * shareA; a.vz += nz * rel * shareA;
    b.vx -= nx * rel * shareB; b.vy -= ny * rel * shareB; b.vz -= nz * rel * shareB;
  }
}
