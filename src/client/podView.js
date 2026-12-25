/**
 * Draws one pod from its simulation state, using the Pod Factory model built from the pod's
 * Workshop spec. Handles bob, bank, the loose swinging and bucking of the parts (podRig.js), exhaust, afterburner plume, reverser buckets,
 * air brakes, cooling vents, heat glow, trail effects, slipstream streaks, compressor stall bangs, smoke from damaged parts, the scrapes of an engine touching the ground, engines spluttering on the last of the fuel, the crash landing when it is gone, and the debris when it wrecks. Nothing here changes the simulation.
 */
import * as THREE from 'three';
import { scene, camera } from './scene.js';
import { particles, COLORS, effects } from './effects.js';
import { grit } from './grit.js';
import { Scrape } from './scrape.js';
import { PodFactory } from './podFactory.js';
import { PodRig } from './podRig.js';
import { Splutter } from './splutter.js';
import { CrashLanding } from './crashLanding.js';
import { audio } from './audio.js';
import { client } from './state.js';
import { thump } from './cockpitHead.js';
import { engineRunning } from '../shared/physics.js';
import { hasReheatMode } from '../shared/flaps.js';
import { tanksOn } from '../shared/podBuild.js';
import { tuning } from '../shared/tuning.js';
import { onCrust, rampLift } from '../shared/track.js';
import { clamp, damp, randRange } from '../shared/utils.js';

const _world = new THREE.Vector3(), _centre = new THREE.Vector3();
const STEAM_RATE = 22;              // puffs a second from the vents of a fuel-spray cooler on reheat
/** Distance (units) between puffs of a water injection trail, and how far behind the nozzle it forms: past the flame. */
const WATER_PUFF = 1.3, WATER_SMOKE_BACK = 3.5;
const GRIT_RATE = 170;              // stones a second off each engine on full rough at 60 units/s
/** How fast the metal inside an engine heats up and cools down to the engine's own heat (share a second), vents shut and open. */
const SOAK = { up: 3, downShut: 0.25, downOpen: 0.8 };
/**
 * A cooler drifts its vents between about 40% and all the way open in a race, and hardly ever shuts them. On the
 * model that stretch is the whole way from shut to open, so that they are seen to move. The heat gauge has the true figure.
 */
const VENTS_LOOK_SHUT = 0.38, VENTS_LOOK_OPEN = 0.74;
const VENT_SPRING = { k: 160, c: 14 };       // quick, with a small bounce at the end
const GLOW_FROM = 0.25, GLOW_FULL = 0.85;     // engine heat where the inside starts to glow, and where it is nearly white
const FINE_FROM = 70;                // units from the camera past which the small detail on the engines is not drawn
const LENS = Math.tan(THREE.MathUtils.degToRad(25));   // half the view of the usual cameras' narrowest lens
const SCRAPE_FROM = 1.5;             // units/s: slower than this nothing is thrown up
const SCRAPE_FULL = 0.45;            // units an engine is pushed into the ground for the hardest scrape
const RACE_TEXTURE_SIZE = 512;      // livery detail in a race; numbers can't be read at race distance anyway

export class PodView {
  constructor(pod) {
    this.pod = pod;
    this.hover = tuning.hoverHeight;
    this.bank = this.pitch = 0;
    this.dustCarry = 0;
    this.debris = null;
    this.smokeCarry = [0, 0, 0];     // left engine, right engine, cockpit
    this.inside = [0, 0];            // heat of the metal behind each engine's vents: it lags the engine, so it glows on a while
    this.ventShut = [true, true];    // each engine's vents have been shut, so opening them lets out a gust
    this.ventOpen = [0, 0];          // how far open the vents are drawn, and how fast they are moving
    this.ventSpeed = [0, 0];
    this.steamCarry = 0;
    this.brakeOpen = [0, 0];         // air brake petals as drawn, left and right engine (0 shut to 1 open)
    this.streakCarry = 0;
    this.waterCarry = 0;
    this.model = PodFactory.buildPod(pod.spec, { textureSize: RACE_TEXTURE_SIZE, race: true });
    this.root = this.model.root;
    this.body = this.model.body;
    this.pieces = [
      ...this.model.engines.map((e) => ({ object: e.group, base: e.base })),
      { object: this.model.cockpit, base: this.model.cockpitBase },
    ];
    this.rig = new PodRig(this.model);
    this.splutter = new Splutter();
    this.fuelSmokeCarry = [0, 0];
    this.scrapes = this.pieces.map(() => new Scrape());
    this.scrapeSide = [0, 0, 0];     // how far to the right of the middle of each part its scar runs
    const lying = this.model.engineRadius;
    this.landing = new CrashLanding([lying, lying, lying]);
    scene.add(this.root);
    this.resetPieces();
  }

  /** Removes the pod from the scene and frees its GPU memory (when a new race replaces the field). */
  dispose() {
    scene.remove(this.root);
    this.model.dispose();
  }

  /** Puts the pieces back together (after a respawn or restart). */
  resetPieces() {
    for (const piece of this.pieces) {
      piece.object.position.copy(piece.base);
      piece.object.rotation.set(0, 0, 0);
    }
    this.model.links.visible = true;
    this.rig.reset();
    this.scrapes.forEach((s) => s.end(Infinity));
    this.splutter.reset();
    this.landing.reset();
    this.debris = null;
    this.final = false;
    this.brakeOpen = [0, 0];
    this.root.visible = true;
    this.hover = tuning.hoverHeight;
  }

  /**
   * The pod wrecked: pieces fly apart. vx, vy is the pod's velocity at impact.
   * final: it is out of the race (destroyed), so the pieces go higher and stay smouldering on the ground.
   */
  onCrash(vx, vy, final = false) {
    const pod = this.pod;
    const fx = Math.cos(pod.heading), fy = Math.sin(pod.heading);
    const forward = vx * fx + vy * fy;
    const right = vx * -fy + vy * fx;
    const lift = final ? 1.6 : 1, scatter = final ? 1.5 : 1;
    this.final = final;
    this.debris = this.pieces.map((piece) => ({
      piece,
      vel: new THREE.Vector3(forward * 0.45 + randRange(-6, 6) * scatter, randRange(8, 16) * lift, right * 0.45 + randRange(-8, 8) * scatter),
      spin: new THREE.Vector3(randRange(-9, 9), randRange(-9, 9), randRange(-9, 9)),
      landed: false,
    }));
    this.model.links.visible = false;
    this.scrapes.forEach((s) => s.end(Infinity));
    for (const e of this.model.engines) { e.flame.visible = false; e.exhaust.visible = false; }
    this.body.rotation.set(0, 0, 0);
    this.root.position.set(pod.x, 0, pod.y);
  }

  /** Wrecked some time ago, and nobody was looking: the pieces are where they fell. crash: that event, if it is known. */
  lieWrecked(crash) {
    if (crash?.cause === 'fault') return;
    this.onCrash(crash?.vx ?? 0, crash?.vy ?? 0, crash?.final ?? !!this.pod.dnf);
    for (let t = 0; t < 3; t += 1 / 30) this.updateDebris(1 / 30);
  }

  /** Runs once per rendered frame. */
  update(dt, time) {
    const pod = this.pod;
    if (pod.state === 'crashed') { this.updateDebris(dt); return; }
    const T = tuning;
    const speed = pod.speed;
    const speedNorm = clamp(speed / 100, 0, 1.3);
    // z: off the ground in a jump. On a ramp the sim keeps z at 0 until the lip, so lift the model up
    // the wedge (at the engines, which lead, as well as the middle) and ease it into the flight.
    const fx = Math.cos(pod.heading), fy = Math.sin(pod.heading);
    const lift = Math.max(rampLift(pod.x, pod.y, pod.z > 0), rampLift(pod.x + fx * 2.6, pod.y + fy * 2.6, pod.z > 0));
    this.onRamp = lift > 0 && pod.z === 0;
    this.root.position.set(pod.x, pod.z + lift, pod.y);
    this.root.rotation.y = -pod.heading;
    this.root.visible = pod.ghostTimer <= 0 || Math.floor(time * 12) % 2 === 0;

    this.splutter.update(pod, dt, (i, strength) => this.onCough(i, strength));
    const starved = this.splutter.engines;

    // Each piece bobs on its own rhythm; faster means more ground buzz.
    const t = time + pod.name.length * 1.3;
    const alive = pod.state !== 'dead';
    const baseY = this._baseY || (this._baseY = [0, 0, 0]);
    if (alive || !this.landing.pieces) {
      this.hover = damp(this.hover, T.hoverHeight, 4, dt);
      const bob = T.bobAmount, buzz = speedNorm * 0.06;
      baseY[0] = this.hover + bob * Math.sin(t * 5.1) + buzz * Math.sin(t * 31);
      baseY[1] = this.hover + bob * Math.sin(t * 4.7 + 1.3) + buzz * Math.sin(t * 29 + 2);
      baseY[2] = this.hover * 0.8 + bob * 0.6 * Math.sin(t * 3.3 + 2);
    }
    if (alive) this.landing.reset();
    // Engines off: it sinks, hits the ground and skids (crashLanding.js), held up a little by each last cough.
    else this.landing.update(pod, dt, baseY, [0.5 * starved[0].surge, 0.5 * starved[1].surge, 0], (i, strength) => this.onGroundHit(i, strength));

    // Whole pod banks into the turn and dips its nose under braking; the parts swing and buck on top (podRig.js).
    this.bank = damp(this.bank, clamp(pod.angVel * T.bankAmount * (0.3 + speedNorm), -0.5, 0.5), 6, dt);
    // In a jump the nose follows the climb and the fall.
    const pitchTarget = pod.z > 0 ? clamp(pod.vz * 0.012, -0.25, 0.25) : this.onRamp ? 0.25 : !alive ? 0 : clamp(pod.forwardAccel * 0.004, -0.12, 0);
    this.pitch = damp(this.pitch, pitchTarget, pod.z > 0 ? 6 : 4, dt);
    this.body.rotation.set(this.bank, 0, this.pitch);
    this.rig.overGround = !this.onRamp;
    this.rig.update(pod, dt, baseY, starved);

    // Nozzle glow follows revs, afterburner plume follows how lit it is,
    // reverser buckets swing in behind the nozzle, heat tints the engine red.
    this.engines().forEach(([visual, engine], i) => {
      const { cut, surge } = starved[i];
      visual.exhaust.visible = (engineRunning(pod, engine) && engine.reverser < 0.5 && cut < 0.5) || surge > 0.15;
      visual.exhaust.scale.setScalar(0.45 + engine.power * 0.7 + Math.random() * 0.12);
      visual.exhaustMaterial.color.set(engine.power > 0.9 ? 0xffc070 : 0xff8a30);
      const lit = Math.max(engine.afterburner * (1 - cut), 0.45 * surge);      // it spits flame as it catches
      visual.flame.visible = lit > 0.02;
      if (visual.flame.visible) {
        const flicker = 0.85 + Math.random() * 0.3;
        visual.flame.scale.set(lit * flicker, 0.75 + 0.25 * lit, 0.75 + 0.25 * lit);
        // The shock diamonds stand still in the flame while it flickers round them, and shimmer.
        visual.diamonds.scale.x = 1 / flicker;
        visual.diamondMaterials.forEach((m, i) => { m.opacity = m.userData.opacity * (0.85 + 0.15 * Math.sin(time * 41 + i * 2.1)) * lit; });
      }
      for (const pivot of visual.reverserPivots) pivot.rotation.y = pivot.userData.side * engine.reverser * 2.2;
      const heatGlow = clamp((engine.heat - 0.65) / 0.35, 0, 1);     // the vents show what is under this
      visual.material.emissive.setRGB(heatGlow * 0.8, heatGlow * 0.12, 0);
    });

    this.updateAirBrakes(dt, time, speed);
    this.updateDropTanks(dt);

    // A long lens (a replay's trackside cameras) brings it closer.
    const fineFrom = FINE_FROM * Math.max(1, LENS / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    const near = camera.position.distanceToSquared(this.root.position) < fineFrom * fineFrom;
    for (const { fine } of this.model.engines) if (fine) fine.visible = near;
    this.root.updateMatrixWorld(true);
    this.updateVents(dt, time, speed);
    this.spawnTrailEffects(dt, speed);
  }

  /** Drop tanks tumble away behind once half the fuel is gone, and are back on after a stop for fuel. */
  updateDropTanks(dt) {
    const tanks = this.model.dropTanks;
    if (!tanks.length) return;
    this.tankFall = tanksOn(this.pod) ? 0 : (this.tankFall ?? 1) + dt;
    const t = this.tankFall;
    tanks.forEach((tank) => {
      tank.userData.rest ??= tank.position.clone();
      tank.visible = t < 0.8;
      const out = Math.sign(tank.userData.rest.z);
      tank.position.copy(tank.userData.rest).add(_world.set(-14 * t, -5 * t * t, out * 5 * t));
      tank.rotation.set(0, out * 2 * t, 3 * t);
    });
  }

  /**
   * Air brakes: the petals fan out when the pod brakes (engine.airBrake, which the simulation uses
   * for drag and, with one side open, turning), and flick open on the inside engine in a hard turn at speed, for show only. They buffet
   * in the airflow while open.
   */
  updateAirBrakes(dt, time, speed) {
    const pod = this.pod;
    const { engineL, engineR } = pod.components;
    const hardTurn = pod.state === 'racing' && speed > 25 ? clamp((Math.abs(pod.angVel) - 0.9) / 0.6, 0, 1) * 0.75 : 0;
    const inside = pod.angVel > 0 ? 1 : 0;            // spinning right: the right engine is on the inside
    this.model.engines.forEach((visual, i) => {
      const braking = pod.state === 'racing' ? (i ? engineR : engineL).airBrake : 0;
      const want = Math.max(braking, i === inside ? hardTurn : 0);
      this.brakeOpen[i] = damp(this.brakeOpen[i], want, want > this.brakeOpen[i] ? 14 : 6, dt);
      const open = this.brakeOpen[i];
      visual.airBrakes.forEach((hinge, k) => {
        const buffet = open > 0.05 ? 0.06 * open * clamp(speed / 80, 0, 1) * Math.sin(time * 37 + k * 1.7) : 0;
        hinge.rotation.z = -(open * PodFactory.AIR_BRAKE_SWING + buffet);
      });
      if (this.rig.overGround) this.rig.ground.foldBrakes(i);
    });
  }

  /**
   * Cooling vents follow the simulation's (engine.flapPos), with the movement made bigger, and show how hot it is inside. The
   * metal in there soaks up heat faster than it loses it, so vents that open on a hot engine glow until it cools.
   */
  updateVents(dt, time, speed) {
    const pod = this.pod;
    this.engines().forEach(([visual, engine], i) => {
      const vents = visual.vents;
      if (!vents) return;
      const want = clamp((engine.flapPos - VENTS_LOOK_SHUT) / (VENTS_LOOK_OPEN - VENTS_LOOK_SHUT), 0, 1);
      for (let left = dt; left > 1e-6; left -= 1 / 120) {
        const h = Math.min(left, 1 / 120);
        this.ventSpeed[i] += (VENT_SPRING.k * (want - this.ventOpen[i]) - VENT_SPRING.c * this.ventSpeed[i]) * h;
        this.ventOpen[i] += this.ventSpeed[i] * h;
        if (this.ventOpen[i] < 0) { this.ventOpen[i] = 0; this.ventSpeed[i] *= -0.3; }
      }
      const open = this.ventOpen[i], hot = engine.heat + 0.1 * engine.afterburner;
      this.inside[i] = damp(this.inside[i], hot, hot > this.inside[i] ? SOAK.up : SOAK.downShut + (SOAK.downOpen - SOAK.downShut) * open, dt);
      const glow = clamp((this.inside[i] - GLOW_FROM) / (GLOW_FULL - GLOW_FROM), 0, 1);
      vents.set(open, glow, clamp(speed / 80, 0, 1), time);

      // Opening them on a hot engine lets out a gust of hot air.
      if (open < 0.12) this.ventShut[i] = true;
      else if (open > 0.35 && this.ventShut[i]) {
        this.ventShut[i] = false;
        if (glow > 0.35) for (const mouth of vents.mouths) this.ventPuff(visual, mouth, COLORS.exhaust, 0.35 * glow, 0.25);
      }
      // Fuel sprayed on the hot core flashes to vapour while the afterburner is lit (flaps.js reheat modes).
      if (visual.vents.steams && engine.afterburner > 0.5 && hasReheatMode(pod)) {
        this.steamCarry += dt * STEAM_RATE;
        for (; this.steamCarry >= 1; this.steamCarry--) this.ventPuff(visual, vents.mouths[Math.floor(Math.random() * vents.mouths.length)], COLORS.dust, 0.3, 0.45);
      }
    });
  }

  /** A puff out of one vent, thrown outwards and left behind. */
  ventPuff(visual, mouth, color, alpha, life) {
    const pod = this.pod;
    visual.group.getWorldPosition(_centre);
    _world.copy(mouth).applyMatrix4(visual.group.matrixWorld);
    _centre.subVectors(_world, _centre).normalize().multiplyScalar(randRange(4, 8));
    particles.spawn(_world.x, _world.y, _world.z, pod.vx * 0.8 + _centre.x, Math.abs(_centre.y), pod.vy * 0.8 + _centre.z,
      { size: 0.35, grow: 2.5, life, color, alpha, drag: 3 });
  }

  /**
   * A compressor stall on one engine (engineKey 'engineL' or 'engineR'): it bangs, belches flame out of
   * the intake and the nozzle, and puffs smoke (black if it choked on another pod's smoke).
   */
  onStall(engineKey, smoke) {
    if (this.pod.state !== 'racing') return;
    const visual = this.model.engines[engineKey === 'engineL' ? 0 : 1];
    const pod = this.pod;
    const fx = Math.cos(pod.heading), fy = Math.sin(pod.heading);
    visual.exhaust.getWorldPosition(_world);
    const length = pod.spec.engine.length;
    const ix = _world.x + fx * length, iz = _world.z + fy * length;    // the intake, an engine length ahead of the nozzle
    for (let n = 0; n < 7; n++) {
      // Flame out of the intake (forwards), and a gout out of the back.
      particles.spawn(ix, _world.y, iz, pod.vx + fx * randRange(6, 14) + randRange(-3, 3), randRange(0, 2), pod.vy + fy * randRange(6, 14) + randRange(-3, 3),
        { size: randRange(0.6, 1.1), grow: 2, life: randRange(0.15, 0.3), color: COLORS.fire, alpha: 0.95, drag: 4 });
      particles.spawn(_world.x, _world.y, _world.z, pod.vx * 0.5 - fx * randRange(8, 16), randRange(0, 2), pod.vy * 0.5 - fy * randRange(8, 16),
        { size: randRange(0.8, 1.4), grow: 2, life: randRange(0.2, 0.35), color: COLORS.fire, alpha: 0.9, drag: 3 });
    }
    for (let n = 0; n < 4; n++) {
      particles.spawn(ix, _world.y + 0.3, iz, pod.vx * 0.6 + randRange(-2, 2), randRange(1, 3), pod.vy * 0.6 + randRange(-2, 2),
        { size: 1, grow: 3, life: 0.9, color: smoke ? COLORS.blackSmoke : COLORS.smoke, alpha: 0.5, drag: 1.5 });
    }
  }

  /** Pairs of [model engine, simulation engine state], left then right. */
  engines() {
    const c = this.pod.components;
    return [[this.model.engines[0], c.engineL], [this.model.engines[1], c.engineR]];
  }

  spawnTrailEffects(dt, speed) {
    const pod = this.pod;
    const engines = this.engines();
    // Dust kicked up under the engines, more with speed. None when it is high in the air.
    // Over salt crust the jet wash breaks it up: a much bigger, brighter spray thrown higher.
    const crust = pod.z <= 2 && onCrust(pod);
    // Off the marked course on an open course: the rough throws up a thick cloud and stones.
    const rough = pod.z <= 2 && pod.state === 'racing' ? pod.rough ?? 0 : 0;
    const thick = crust || rough > 0.5;
    this.dustCarry += pod.z > 2 ? 0 : speed * dt * (crust ? 0.7 : 0.22 + 0.5 * rough);
    while (this.dustCarry >= 1) {
      this.dustCarry -= 1;
      const [visual] = engines[Math.random() < 0.5 ? 0 : 1];
      visual.exhaust.getWorldPosition(_world);
      particles.spawn(_world.x + randRange(-0.8, 0.8), 0.4, _world.z + randRange(-0.8, 0.8),
        pod.vx * 0.12 + randRange(-2, 2), randRange(0.5, 2) * (thick ? 3 : 1), pod.vy * 0.12 + randRange(-2, 2),
        { size: randRange(1, 1.8), grow: thick ? 6 : 4.5, life: randRange(0.9, 1.6), color: COLORS.dust, alpha: thick ? 0.5 : 0.32 });
    }
    const fx = Math.cos(pod.heading), fy = Math.sin(pod.heading);
    // Grit off the rough (a rock garden too) and off broken salt crust, from under the front of each engine.
    const loose = Math.max(rough, crust ? 0.4 : 0);
    if (loose > 0.05 && speed > 12) {
      const reach = pod.spec.engine.length * 0.7;
      for (const [visual] of engines) {
        visual.exhaust.getWorldPosition(_world);
        grit.kickUp(_world.x + fx * reach, _world.z + fy * reach, pod.vx, pod.vy, dt * GRIT_RATE * loose * clamp(speed / 60, 0, 1.4));
      }
    }
    for (const [visual, engine] of engines) {
      visual.exhaust.getWorldPosition(_world);
      if (engine.afterburner > 0.3 && Math.random() < 0.8) {
        particles.spawn(_world.x - fx * 3, _world.y, _world.z - fy * 3, pod.vx * 0.6 - fx * 20, 0, pod.vy * 0.6 - fy * 20,
          { size: 0.9, grow: -1.5, life: 0.2, color: COLORS.boost, alpha: 0.9, drag: 3 });
      }
      // Reversed exhaust blows forward and out past the buckets.
      if (engine.reverser > 0.5 && engine.power > 0.15 && Math.random() < 0.6) {
        const side = randRange(-1, 1) * 8;
        particles.spawn(_world.x, _world.y, _world.z, pod.vx + fx * 12 - fy * side, randRange(0, 2), pod.vy + fy * 12 + fx * side,
          { size: 0.8, grow: 3, life: 0.5, color: COLORS.dust, alpha: 0.35, drag: 3 });
      }
      if ((engine.flameout > 0 || engine.heat > 0.85) && pod.state === 'racing' && Math.random() < 0.5) {
        particles.spawn(_world.x, _world.y + 0.3, _world.z, pod.vx * 0.3, randRange(1, 3), pod.vy * 0.3,
          { size: 1, grow: 3, life: 1.2, color: COLORS.smoke, alpha: 0.45, drag: 1.2 });
      }
    }
    // Slipstream: faint streaks of air peel back past the nose while the pod sits in a tow.
    const draft = pod.state === 'racing' ? pod.draft ?? 0 : 0;
    this.streakCarry += draft > 0.2 ? dt * 40 * draft : 0;
    while (this.streakCarry >= 1) {
      this.streakCarry -= 1;
      const side = randRange(-1, 1) * 3, ahead = randRange(4, 7);
      particles.spawn(pod.x + fx * ahead - fy * side, randRange(1, 2.5), pod.y + fy * ahead + fx * side,
        pod.vx * 0.55, 0, pod.vy * 0.55,
        { size: randRange(0.25, 0.45), grow: 0.5, life: randRange(0.25, 0.4), color: COLORS.boost, alpha: 0.35, drag: 0 });
    }
    this.spawnWaterSmoke(dt, speed);
    this.spawnDamageSmoke(dt);
    this.spawnFuelSmoke(dt);
    this.spawnScrapes(dt, speed);
  }

  /** A starved engine catches for a moment (splutter.js): a bang, a spit of flame and a ball of smoke. */
  onCough(i, strength) {
    const pod = this.pod;
    this.model.engines[i].exhaust.getWorldPosition(_world);
    effects.fuelCough(_world.x, _world.y, _world.z, pod.vx, pod.vy, Math.cos(pod.heading), Math.sin(pod.heading), strength);
    if (client.followed !== pod || client.screen !== 'race') return;
    audio.bang(0.1 + 0.25 * strength, 0.25, 420);
    thump(0.15 * strength, i ? 0.7 : -0.7);
  }

  /** Part of the pod hits the ground with the engines off (crashLanding.js). i: left engine, right engine, cockpit. */
  onGroundHit(i, strength) {
    const pod = this.pod, at = this.pieces[i].object.getWorldPosition(_world);
    this.rig.knock(i, strength);
    effects.dustBurst(at.x, at.z, Math.round(4 + 12 * strength));
    if (pod.speed > 5) {
      grit.scrape(at.x, at.z, pod.vx, pod.vy, 30 * strength);
      grit.thump(at.x, at.z, pod.vx, pod.vy, 14 * strength);
    }
    if (client.followed !== pod || client.screen !== 'race') return;
    audio.bang(0.08 + 0.35 * strength, 0.4, 500);
    thump((i === 2 ? 0.7 : 0.4) * strength, [-0.7, 0.7, 0][i]);       // your own seat hitting the ground is the one you feel
  }

  /** Engines short of fuel smoke in puffs as they cut out, then trail it all the way down (splutter.js). */
  spawnFuelSmoke(dt) {
    const pod = this.pod;
    const length = pod.spec.engine.length, fx = Math.cos(pod.heading), fy = Math.sin(pod.heading);
    this.splutter.engines.forEach(({ smoke }, i) => {
      if (smoke < 0.03) { this.fuelSmokeCarry[i] = 0; return; }
      this.fuelSmokeCarry[i] += dt * (3 + 24 * smoke);
      if (this.fuelSmokeCarry[i] < 1) return;
      this.model.engines[i].exhaust.getWorldPosition(_world);
      for (; this.fuelSmokeCarry[i] >= 1; this.fuelSmokeCarry[i]--) {
        // Out of the nozzle, and out of the body of the engine, which is far enough ahead to be seen from the seat.
        const up = Math.random() * length * 0.8;
        effects.fuelSmoke(_world.x + fx * up, _world.y + (up > 0.5 ? 0.5 : 0), _world.z + fy * up, pod.vx, pod.vy, smoke);
      }
    });
  }

  /**
   * Sparks, dirt and a scar in the ground from whatever is dragging along it: an engine that dips too low in a turn or as a
   * jump lands (groundTouch.js), or any of it after a crash landing.
   */
  spawnScrapes(dt, speed) {
    if (dt <= 0) return;
    const pod = this.pod, down = pod.state === 'dead';
    const slip = speed > 1 ? Math.abs(-pod.vx * Math.sin(pod.heading) + pod.vy * Math.cos(pod.heading)) / speed : 0;
    this.rig.ground.touch.forEach(({ depth, at }, i) => {
      const skid = down && this.landing.dragging(i);
      if (speed < SCRAPE_FROM || !(depth > 0 || skid)) { this.scrapes[i].end(dt); return; }
      // The sparks fly from the lowest point, which can jump from the nose to the tail. The scar runs level with the middle
      // of the part and only as far to the side as that point is, so it doesn't jump about.
      const middle = this.pieces[i].object.getWorldPosition(_world);
      const rx = -Math.sin(pod.heading), rz = Math.cos(pod.heading), scrape = this.scrapes[i];
      const side = depth ? (at.x - middle.x) * rx + (at.z - middle.z) * rz : 0;
      this.scrapeSide[i] = scrape.on ? damp(this.scrapeSide[i], side, 10, dt) : side;
      const hard = down ? 0.45 : clamp(depth / SCRAPE_FULL, 0.2, 1);      // three parts drag at once after a crash landing
      scrape.drag(dt, { x: middle.x + rx * this.scrapeSide[i], z: middle.z + rz * this.scrapeSide[i], atX: depth ? at.x : middle.x, atZ: depth ? at.z : middle.z, vx: pod.vx, vz: pod.vy, hard, width: 1.2 + 0.9 * hard + slip });
    });
  }

  /**
   * Water injection leaves a thick black trail, as it did behind the jets that used it for take-off. It
   * stops dead when the water does. The puffs are spaced by distance, spread back over the ground covered
   * since the last frame, so the trail is unbroken at any speed or frame rate.
   */
  spawnWaterSmoke(dt, speed) {
    const pod = this.pod, flow = pod.waterFlow ?? 0;
    if (flow <= 0.05) { this.waterCarry = 0; return; }
    const fx = Math.cos(pod.heading), fy = Math.sin(pod.heading);
    this.waterCarry += Math.max(speed, 25) * dt / WATER_PUFF;
    const puffs = Math.floor(this.waterCarry);
    this.waterCarry -= puffs;
    for (const [visual] of puffs ? this.engines() : []) {
      visual.exhaust.getWorldPosition(_world);
      for (let n = 0; n < puffs; n++) {
        const ago = (n + Math.random()) / puffs * dt;
        effects.waterSmoke(_world.x - fx * WATER_SMOKE_BACK - pod.vx * ago, _world.y, _world.z - fy * WATER_SMOKE_BACK - pod.vy * ago, pod.vx, pod.vy, fx, fy, flow);
      }
    }
  }

  /**
   * Damaged parts trail smoke: light grey once worn, thick and black with flickers of fire
   * when close to giving out. Starts below 75% condition, a steady rate whatever the frame rate.
   */
  spawnDamageSmoke(dt) {
    const pod = this.pod;
    const c = pod.components;
    const sources = [[this.model.engines[0].exhaust, c.engineL], [this.model.engines[1].exhaust, c.engineR], [this.model.cockpit, c.cockpit]];
    sources.forEach(([object, part], i) => {
      const severity = clamp((0.75 - part.integrity) / 0.75, 0, 1);
      if (severity <= 0) { this.smokeCarry[i] = 0; return; }
      this.smokeCarry[i] += dt * (6 + 26 * severity);
      if (this.smokeCarry[i] < 1) return;
      object.getWorldPosition(_world);
      while (this.smokeCarry[i] >= 1) {
        this.smokeCarry[i] -= 1;
        effects.damageSmoke(_world.x, _world.y, _world.z, pod.vx, pod.vy, severity);
      }
    });
  }

  updateDebris(dt) {
    if (!this.debris) return;
    for (const d of this.debris) {
      const obj = d.piece.object;
      d.vel.y -= 30 * dt;
      obj.position.addScaledVector(d.vel, dt);
      obj.rotation.x += d.spin.x * dt; obj.rotation.y += d.spin.y * dt; obj.rotation.z += d.spin.z * dt;
      if (obj.position.y < 0.5) {
        obj.position.y = 0.5;
        if (!d.landed) {
          d.landed = true;
          obj.getWorldPosition(_world);
          effects.dustBurst(_world.x, _world.z, 14);
          effects.scorch(_world.x, _world.z, randRange(2, 3.5));
        }
        d.vel.y = -d.vel.y * 0.3;
        d.vel.x *= 0.6; d.vel.z *= 0.6;
        d.spin.multiplyScalar(0.6);
      } else if (Math.random() < 0.4) {
        obj.getWorldPosition(_world);
        particles.spawn(_world.x, _world.y, _world.z, 0, 1, 0,
          { size: 1.2, grow: 3, life: 1, color: COLORS.smoke, alpha: 0.5 });
      }
      // A destroyed pod's wreckage keeps burning where it lies.
      if (this.final && d.landed && Math.random() < 6 * dt) {
        obj.getWorldPosition(_world);
        effects.damageSmoke(_world.x, 0.6, _world.z, 0, 0, 0.9);
      }
    }
  }
}
