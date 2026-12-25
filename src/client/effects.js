/**
 * Visual effects: one pooled particle system (dust, fire, smoke) drawn as soft
 * round points, plus pooled scorch marks left by wrecks. Grit, sparks and scraps are in grit.js.
 */
import * as THREE from 'three';
import { renderer, scene, camera } from './scene.js';
import { randRange } from '../shared/utils.js';
import { clearScars } from './scars.js';

export class ParticleSystem {
  constructor(max) {
    this.max = max;
    this.next = 0;
    this.position = new Float32Array(max * 3);
    this.color = new Float32Array(max * 3);
    this.alpha = new Float32Array(max);
    this.size = new Float32Array(max);
    this.velocity = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    this.grow = new Float32Array(max);
    this.startAlpha = new Float32Array(max);
    this.gravity = new Float32Array(max);
    this.drag = new Float32Array(max);
    this.insideFov = null;           // lens angle of the cockpit view while it is in use
    this.outsideFov = camera.fov;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.position, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(this.color, 3));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    this.geometry = geo;
    this.material = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 1 }, uClear: { value: 0 } },
      transparent: true,
      depthWrite: false,
      vertexShader: `
        attribute vec3 aColor; attribute float aAlpha; attribute float aSize;
        uniform float uScale, uClear;
        varying vec3 vColor; varying float vAlpha;
        void main() {
          vColor = aColor; vAlpha = aAlpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          if (uClear > 0.0) vAlpha *= smoothstep(uClear * 0.3, uClear, -mv.z);
          gl_PointSize = aSize * uScale / -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        varying vec3 vColor; varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5 || vAlpha <= 0.0) discard;
          gl_FragColor = vec4(vColor, vAlpha * smoothstep(0.5, 0.1, d));
        }`,
    });
    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  spawn(x, y, z, vx, vy, vz, { size = 1, grow = 0, life = 1, color = [1, 1, 1], alpha = 1, gravity = 0, drag = 1.5 } = {}) {
    const i = this.next;
    this.next = (this.next + 1) % this.max;
    this.position.set([x, y, z], i * 3);
    this.velocity.set([vx, vy, vz], i * 3);
    this.color.set(color, i * 3);
    this.size[i] = size; this.grow[i] = grow;
    this.life[i] = life; this.maxLife[i] = life;
    this.alpha[i] = alpha; this.startAlpha[i] = alpha;
    this.gravity[i] = gravity; this.drag[i] = drag;
  }

  update(dt) {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) { this.alpha[i] = 0; continue; }
      this.life[i] -= dt;
      const k = i * 3;
      const slow = Math.exp(-this.drag[i] * dt);
      this.velocity[k] *= slow; this.velocity[k + 2] *= slow;
      this.velocity[k + 1] = this.velocity[k + 1] * slow - this.gravity[i] * dt;
      this.position[k] += this.velocity[k] * dt;
      this.position[k + 1] = Math.max(0.1, this.position[k + 1] + this.velocity[k + 1] * dt);
      this.position[k + 2] += this.velocity[k + 2] * dt;
      this.size[i] += this.grow[i] * dt;
      this.alpha[i] = Math.max(0, this.startAlpha[i] * (this.life[i] / this.maxLife[i]));
    }
    for (const name of ['position', 'aAlpha', 'aSize', 'aColor']) this.geometry.attributes[name].needsUpdate = true;
  }

  /** Nothing in the air: a replay jumping to another moment. */
  clear() { this.life.fill(0); }

  /** Keeps point sizes in world units whatever the window size. */
  resize() {
    if (!this.insideFov) this.outsideFov = camera.fov;
    this.updateScale();
  }

  /** The lens angle of the cockpit view or a trackside camera, and how near (units) particles start to fade out. null and 0: back outside. */
  setView(insideFov, clear) {
    this.insideFov = insideFov;
    this.material.uniforms.uClear.value = clear;
    this.updateScale();
  }

  updateScale() {
    this.material.uniforms.uScale.value = renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad((this.insideFov ?? this.outsideFov) / 2)));
  }
}

export const particles = new ParticleSystem(6000);

export const COLORS = {
  dust: [0.84, 0.69, 0.50],
  spark: [1.0, 0.75, 0.35],
  fire: [1.0, 0.55, 0.18],
  smoke: [0.22, 0.19, 0.17],
  greySmoke: [0.55, 0.53, 0.5],
  blackSmoke: [0.08, 0.07, 0.06],
  dirt: [0.45, 0.32, 0.2],
  exhaust: [1.0, 0.62, 0.25],
  boost: [1.0, 0.92, 0.75],
};

// Scorch marks left on the ground by wrecks. Pooled, oldest reused first.
export const scorchMarks = [];
let nextScorch = 0;
{
  const geo = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2);
  for (let i = 0; i < 40; i++) {
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      color: 0x1a120c, transparent: true, opacity: 0.5, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2 }));
    mesh.visible = false;
    scene.add(mesh);
    scorchMarks.push(mesh);
  }
}

export const effects = {
  scorch(x, z, size) {
    const mark = scorchMarks[nextScorch];
    nextScorch = (nextScorch + 1) % scorchMarks.length;
    mark.position.set(x, 0.07, z);
    mark.scale.setScalar(size);
    mark.visible = true;
  },
  dustBurst(x, z, amount = 20) {
    for (let i = 0; i < amount; i++) {
      const a = Math.random() * Math.PI * 2, s = randRange(4, 16);
      particles.spawn(x, 0.6, z, Math.cos(a) * s, randRange(0.5, 3), Math.sin(a) * s,
        { size: randRange(1.5, 3), grow: 5, life: randRange(1, 2.2), color: COLORS.dust, alpha: 0.5 });
    }
  },
  /**
   * A destroyed pod slamming into the ground: a fireball, a ring of dust racing outwards,
   * dirt and rock thrown high, and a pall of black smoke. vx, vz: the pod's velocity, which
   * carries the splash forward.
   */
  groundSplash(x, z, vx = 0, vz = 0) {
    const carryX = vx * 0.35, carryZ = vz * 0.35;
    for (let i = 0; i < 70; i++) {
      particles.spawn(x + randRange(-2, 2), randRange(1, 3), z + randRange(-2, 2),
        carryX + randRange(-20, 20), randRange(3, 20), carryZ + randRange(-20, 20),
        { size: randRange(2, 4.5), grow: 9, life: randRange(0.4, 0.9), color: COLORS.fire, alpha: 1, drag: 2.5 });
    }
    // Shock ring of dust along the ground.
    for (let i = 0; i < 90; i++) {
      const a = (i / 90) * Math.PI * 2 + randRange(-0.05, 0.05), s = randRange(28, 42);
      particles.spawn(x, 0.5, z, Math.cos(a) * s + carryX, randRange(0.3, 2), Math.sin(a) * s + carryZ,
        { size: randRange(2.5, 4), grow: 7, life: randRange(1.2, 2.2), color: COLORS.dust, alpha: 0.6, drag: 2.2 });
    }
    // Dirt and rock thrown up, falling back down.
    for (let i = 0; i < 60; i++) {
      particles.spawn(x + randRange(-2, 2), 1, z + randRange(-2, 2),
        carryX + randRange(-14, 14), randRange(18, 38), carryZ + randRange(-14, 14),
        { size: randRange(0.5, 1.2), life: randRange(1.4, 2.4), color: COLORS.dirt, alpha: 0.95, gravity: 32, drag: 0.4 });
    }
    // A column of black smoke.
    for (let i = 0; i < 45; i++) {
      particles.spawn(x + randRange(-3, 3), randRange(1, 4), z + randRange(-3, 3),
        carryX * 0.3 + randRange(-3, 3), randRange(5, 14), carryZ * 0.3 + randRange(-3, 3),
        { size: randRange(3, 5), grow: 6, life: randRange(2.5, 4), color: COLORS.blackSmoke, alpha: 0.65, drag: 0.9 });
    }
    this.dustBurst(x, z, 40);
    this.scorch(x, z, randRange(7, 9));
  },
  /** Smoke from a damaged engine. severity: 0 (just worn) to 1 (about to go). */
  damageSmoke(x, y, z, vx, vz, severity) {
    const shade = COLORS.smoke.map((c, i) => c + (COLORS.greySmoke[i] - c) * (1 - severity));
    particles.spawn(x + randRange(-0.4, 0.4), y + 0.3, z + randRange(-0.4, 0.4), vx * 0.25 + randRange(-1, 1), randRange(1.5, 4), vz * 0.25 + randRange(-1, 1),
      { size: 0.9 + severity, grow: 3 + 3 * severity, life: randRange(0.9, 1.5) + severity, color: shade, alpha: 0.3 + 0.35 * severity, drag: 1.2 });
    if (severity > 0.55 && Math.random() < severity * 0.5) {
      particles.spawn(x, y + 0.2, z, vx * 0.4 + randRange(-2, 2), randRange(1, 4), vz * 0.4 + randRange(-2, 2),
        { size: randRange(0.6, 1.2), grow: -0.5, life: randRange(0.15, 0.35), color: COLORS.fire, alpha: 0.95, drag: 2 });
    }
  },
  /** Water injection: thick black smoke billowing out behind a jet. fx, fz: the way the pod points; flow: 0 to 1. */
  waterSmoke(x, y, z, vx, vz, fx, fz, flow) {
    particles.spawn(x + randRange(-0.3, 0.3), y + randRange(-0.2, 0.3), z + randRange(-0.3, 0.3),
      vx * 0.15 - fx * 6 + randRange(-1.5, 1.5), randRange(0.2, 1.6), vz * 0.15 - fz * 6 + randRange(-1.5, 1.5),
      { size: randRange(2, 3.2), grow: randRange(3.5, 6), life: randRange(1.8, 2.8), color: COLORS.blackSmoke, alpha: randRange(0.45, 0.65) * flow, drag: 1.4 });
  },
  /** A starved engine catching for a moment: flame spat out of the nozzle and a ball of smoke. fx, fz: the way the pod points. */
  fuelCough(x, y, z, vx, vz, fx, fz, strength) {
    for (let n = 0; n < 4 + 4 * strength; n++) {
      particles.spawn(x, y, z, vx * 0.7 - fx * randRange(6, 18), randRange(-1, 2), vz * 0.7 - fz * randRange(6, 18),
        { size: randRange(0.6, 1.3), grow: 2, life: randRange(0.12, 0.3), color: COLORS.fire, alpha: 0.95, drag: 3 });
    }
    for (let n = 0; n < 3 + 3 * strength; n++) this.fuelSmoke(x - fx, y, z - fz, vx, vz, 1);
  },
  /** Smoke off an engine short of fuel: mostly soot, some pale. It is carried along, so it hangs about the pod. amount: 0 to 1. */
  fuelSmoke(x, y, z, vx, vz, amount) {
    const soot = Math.random() < 0.65, keep = randRange(0.35, 0.75);
    particles.spawn(x + randRange(-0.3, 0.3), y + randRange(-0.2, 0.4), z + randRange(-0.3, 0.3), vx * keep + randRange(-1.5, 1.5), randRange(1.5, 4.5), vz * keep + randRange(-1.5, 1.5),
      { size: randRange(0.9, 1.6), grow: randRange(2.5, 5), life: randRange(0.9, 1.9), color: soot ? COLORS.smoke : COLORS.greySmoke, alpha: randRange(0.4, 0.65) * (0.4 + 0.6 * amount), drag: 1 });
  },
  explosion(x, y, z) {
    for (let i = 0; i < 40; i++) {
      particles.spawn(x, y, z, randRange(-14, 14), randRange(2, 14), randRange(-14, 14),
        { size: randRange(1.5, 3), grow: 7, life: randRange(0.35, 0.7), color: COLORS.fire, alpha: 0.95, drag: 2.5 });
    }
    for (let i = 0; i < 30; i++) {
      particles.spawn(x + randRange(-2, 2), y, z + randRange(-2, 2), randRange(-4, 4), randRange(3, 8), randRange(-4, 4),
        { size: randRange(2, 3.5), grow: 5, life: randRange(1.5, 2.8), color: COLORS.smoke, alpha: 0.55, drag: 1 });
    }
    this.dustBurst(x, z, 30);
  },
};

/** Clears scorch marks and scars, e.g. on a restart. */
export function clearGroundMarks() {
  clearScars();
  for (const m of scorchMarks) m.visible = false;
}
