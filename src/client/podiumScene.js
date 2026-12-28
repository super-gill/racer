/**
 * The podium in 3D: up to three machines on a stage at the track, their pilots on the steps in front of them, a grandstand
 * full of people, and confetti and fireworks. Its own scene and camera, drawn by the game's renderer.
 *
 * Only shows what it is given (celebration.js). The ground, the sky and the haze are the loaded track's own.
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { renderer } from './scene.js';
import { PodFactory } from './podFactory.js';
import { trackInfo } from '../shared/track.js';
import { seededRandom } from '../shared/utils.js';

const STEP_HEIGHT = [1.5, 1, 0.65], DECK_HEIGHT = [1.6, 1.1, 0.75];       // for 1st, 2nd and 3rd
const SIDE = [0, -1, 1];                 // the winner in the middle, second on their right hand
const STEP_WIDTH = 2.5, STEPS_AT = 5;    // the steps the pilots stand on, and how far they are in front of the machines
const HOVER = 1.5, NOSE = 1.5;           // how high the machines float over the stage, and where their noses are
const PEOPLE = 520, CONFETTI = 420, SPARKS = 900, BURST = 75;
const PALETTE = ['#e8c25a', '#d8572a', '#f4f1ea', '#3aa6a0', '#b8261c', '#3d7fc1'];

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 400);
const stage = new THREE.Group();         // what belongs to this occasion alone
scene.add(stage);

let built = false, time = 0, wide = 20, centre = 0, burstIn = 0, level = 1;
let ground, sky, hemi, crowd, heads, confetti, sparks, flash;
let models = [], figures = [];
const people = [], flakes = [], embers = [];
let nextEmber = 0;
const at = new THREE.Object3D(), tint = new THREE.Color(), look = new THREE.Vector3();
const random = seededRandom(60);
const between = (a, b) => a + (b - a) * random();

const std = (color, roughness = 0.8, metalness = 0.1) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const wood = std(0x4a3524, 0.9), steel = std(0x3a332b, 0.6, 0.5), dark = std(0x211c17, 0.7, 0.3), gold = std(0xe8b84a, 0.25, 1), skin = std(0xa8744e), visor = std(0x14232c, 0.15, 0.6);

function mesh(geometry, material, x, y, z, parent) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
const box = (w, h, d, material, x, y, z, parent) => mesh(new THREE.BoxGeometry(w, h, d), material, x, y, z, parent);

/** A board with a few words on it. */
function board(w, h, draw, x, y, z, parent) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * 90); canvas.height = Math.round(h * 90);
  draw(canvas.getContext('2d'), canvas.width, canvas.height);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const m = mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, roughness: 0.9, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.35 }), x, y, z, parent);
  m.castShadow = false;
  return m;
}
/** Words as big as they fit. */
function words(g, text, w, h, colour, font = 'Impact, "Arial Narrow", sans-serif') {
  g.fillStyle = colour; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `${Math.round(h * 0.62)}px ${font}`;
  g.fillText(text, w / 2, h * 0.53, w * 0.92);
}

/* ---------- What is always there ---------- */

function build() {
  built = true;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
  pmrem.dispose();
  scene.fog = new THREE.Fog(0xffffff, 45, 190);
  // Dusk: the track's own sky along the ground, dark overhead so that the fireworks show.
  sky = new THREE.Mesh(new THREE.SphereGeometry(200, 24, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { low: { value: new THREE.Color() }, high: { value: new THREE.Color(0x0d1326) } },
    vertexShader: 'varying float up; void main() { up = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 low; uniform vec3 high; varying float up; void main() { gl_FragColor = vec4(mix(low, high, smoothstep(0.0, 0.3, up)), 1.0);\n#include <colorspace_fragment>\n}',
  }));
  scene.add(sky);
  ground = mesh(new THREE.CircleGeometry(200, 40).rotateX(-Math.PI / 2), std(0xffffff, 0.95, 0), 0, 0, 0, scene);

  hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 0.5);
  scene.add(hemi);
  const key = new THREE.SpotLight(0xffe6c0, 2600, 90, 0.62, 0.5, 2);
  key.position.set(13, 19, 24);
  key.target.position.set(0, 1, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.bias = -0.0005; key.shadow.normalBias = 0.04;
  scene.add(key, key.target);
  for (const [x, colour] of [[-17, 0xff9a4a], [17, 0x7ab0ff]]) {
    const rim = new THREE.PointLight(colour, 420, 45, 2);
    rim.position.set(x, 9, -9);
    scene.add(rim);
  }
  flash = new THREE.PointLight(0xffffff, 0, 120, 1.4);
  scene.add(flash);

  // The grandstand, in a curve behind the stage, and the masts with the lamps on.
  const rows = 9;
  for (let r = 0; r < rows; r++) {
    const terrace = mesh(new THREE.CylinderGeometry(30 + r * 1.7, 30 + r * 1.7, 0.9, 48, 1, true, Math.PI * 0.68, Math.PI * 0.64), steel, 0, 1 + r * 0.95, 0, scene);
    terrace.material = r % 2 ? steel : dark;
    terrace.material.side = THREE.DoubleSide;
    terrace.castShadow = false;
  }
  const lamp = new THREE.MeshBasicMaterial({ color: 0xfff0d0, toneMapped: false, fog: false });
  for (const x of [-22, 22]) {
    box(0.5, 20, 0.5, steel, x, 10, -13, scene);
    for (let i = 0; i < 6; i++) mesh(new THREE.SphereGeometry(0.42, 10, 8), lamp, x + (i % 3 - 1) * 1.2, 19.4 + (i > 2 ? 1.2 : 0), -12.6, scene).castShadow = false;
  }
  for (let i = 0; i < PEOPLE; i++) {
    const r = i % rows, a = Math.PI + between(-0.98, 0.98);
    people.push({ x: Math.sin(a) * (30.4 + r * 1.7), y: 1.9 + r * 0.95, z: Math.cos(a) * (30.4 + r * 1.7), phase: random() * 7, beat: between(5, 9), jump: between(0.05, 0.5) });
  }
  crowd = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.28, 0.6, 2, 6), std(0xffffff, 0.9, 0), PEOPLE);
  heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.2, 7, 6), std(0xffffff, 0.9, 0), PEOPLE);
  people.forEach((_, i) => {
    crowd.setColorAt(i, tint.setHSL(random(), between(0.2, 0.7), between(0.04, 0.28)));
    heads.setColorAt(i, tint.setHSL(0.07, 0.45, between(0.08, 0.42)));
  });
  confetti = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.15, 0.09), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), CONFETTI);
  for (let i = 0; i < CONFETTI; i++) flakes.push({ x: 0, y: -1, z: 0, spin: between(2, 7), phase: random() * 7, fall: between(1.1, 2.1) });
  for (const m of [crowd, heads, confetti]) { m.frustumCulled = false; scene.add(m); }

  const points = new THREE.BufferGeometry();
  points.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SPARKS * 3).fill(-999), 3));
  points.setAttribute('color', new THREE.BufferAttribute(new Float32Array(SPARKS * 3), 3));
  sparks = new THREE.Points(points, new THREE.PointsMaterial({ size: 1.5, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false, map: dot() }));
  sparks.frustumCulled = false;
  scene.add(sparks);
  for (let i = 0; i < SPARKS; i++) embers.push({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0, g: 0, b: 0 });
}

/** A soft round spark. */
function dot() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 32;
  const g = canvas.getContext('2d'), glow = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  glow.addColorStop(0, '#fff'); glow.addColorStop(0.35, 'rgba(255,255,255,0.7)'); glow.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = glow; g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(canvas);
}

/* ---------- This occasion ---------- */

/** A pilot on their feet, in the machine's colours, arms to be waved. cup: do they have the trophy? */
function pilot({ base, accent }, cup) {
  const g = new THREE.Group(), suit = std(base, 0.75), trim = std(accent, 0.45);
  for (const s of [-1, 1]) {
    mesh(new THREE.CapsuleGeometry(0.115, 0.6, 4, 10), suit, s * 0.14, 0.5, 0, g);
    box(0.17, 0.13, 0.32, dark, s * 0.14, 0.07, 0.05, g);
  }
  mesh(new THREE.CapsuleGeometry(0.235, 0.42, 4, 14).scale(1.1, 1, 0.8), suit, 0, 1.15, 0, g);
  box(0.5, 0.09, 0.4, trim, 0, 0.9, 0, g);
  box(0.12, 0.5, 0.05, trim, 0, 1.2, 0.18, g);
  mesh(new THREE.SphereGeometry(0.13, 12, 10), skin, 0, 1.62, 0.02, g);
  mesh(new THREE.SphereGeometry(0.215, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.75), trim, 0, 1.68, 0, g);
  mesh(new THREE.SphereGeometry(0.222, 20, 8, Math.PI * 0.18, Math.PI * 0.64, Math.PI * 0.36, Math.PI * 0.24), visor, 0, 1.68, 0, g);
  const arms = [-1, 1].map((s) => {
    const arm = new THREE.Group();
    arm.position.set(s * 0.27, 1.4, 0);
    mesh(new THREE.CapsuleGeometry(0.08, 0.5, 4, 10), suit, 0, 0.3, 0, arm);
    mesh(new THREE.SphereGeometry(0.1, 10, 8), dark, 0, 0.66, 0, arm);
    g.add(arm);
    return arm;
  });
  let trophy = null;
  if (cup) {
    trophy = new THREE.Group();
    const bowl = [[0, 0], [0.2, 0], [0.2, 0.06], [0.05, 0.1], [0.04, 0.26], [0.12, 0.34], [0.24, 0.52], [0.27, 0.74], [0.24, 0.74], [0.2, 0.52], [0, 0.4]].map(([x, y]) => new THREE.Vector2(x, y));
    mesh(new THREE.LatheGeometry(bowl, 20), gold, 0, 0, 0, trophy);
    for (const s of [-1, 1]) mesh(new THREE.TorusGeometry(0.12, 0.025, 6, 14), gold, s * 0.29, 0.56, 0, trophy);
    g.add(trophy);
  }
  return { g, arms, trophy, beat: between(5.5, 7.5), phase: random() * 6 };
}

function clear() {
  for (const { model } of models) { stage.remove(model.root); model.dispose(); }
  models = []; figures = [];
  const kept = new Set([wood, steel, dark, gold, skin, visor]);
  stage.traverse((/** @type {any} */ o) => {
    o.geometry?.dispose();
    if (o.material && !kept.has(o.material)) { o.material.map?.dispose(); o.material.dispose(); }
  });
  stage.clear();
}

/**
 * Sets the stage. steps: [{ place, name, mine, spec }], up to three; one alone stands in the middle. banner: what the board over them says. much: 1 to 3, how big a thing it is.
 */
export function setStage({ steps, banner, level: much }) {
  if (!built) build();
  clear();
  level = much;
  time = 0;
  burstIn = 0.5;
  const { sky: dusk, ground: earth } = trackInfo.look;
  sky.material.uniforms.low.value.set(dusk).multiplyScalar(0.3).lerp(tint.set(0xc8602c), 0.35);
  scene.fog.color.set(dusk).multiplyScalar(0.3);
  ground.material.color.set(earth.base).multiplyScalar(0.3);
  hemi.color.set(dusk);
  hemi.groundColor.set(earth.base);

  // As far apart as the widest of them need.
  models = steps.map(({ spec, place }) => {
    const model = PodFactory.buildPod(spec, { textureSize: 512, race: true });
    for (const e of model.engines) { e.group.position.y = HOVER; e.exhaust.visible = false; }
    model.cockpit.position.y = HOVER * 0.95;
    model.updateLinks();
    const { min, max } = new THREE.Box3().setFromObject(model.root);
    return { model, place, half: Math.max(-min.z, max.z), nose: max.x, long: max.x - min.x };
  });
  let left = 0, right = 0;
  const middle = models[0].half + 0.7;
  models.forEach(({ model, half, nose, long }, i) => {
    const side = SIDE[i], width = half * 2 + 1.4, x = side * (middle + width / 2 + 0.3), high = DECK_HEIGHT[i];
    box(width, high, long + 2, wood, x, high / 2, NOSE - long / 2, stage);
    box(width + 0.02, 0.12, 0.06, gold, x, high - 0.1, NOSE + 1.02, stage);
    // Noses to the camera.
    model.root.rotation.y = -Math.PI / 2;
    model.root.position.set(x, high, NOSE - nose);
    stage.add(model.root);
    left = Math.min(left, x - width / 2); right = Math.max(right, x + width / 2);
  });
  wide = right - left;
  centre = (left + right) / 2;

  steps.forEach(({ place, name, mine, spec }, i) => {
    const x = SIDE[i] * STEP_WIDTH, high = STEP_HEIGHT[i], figure = pilot(spec.livery, i === 0);
    box(STEP_WIDTH - 0.04, high, 1.9, dark, x, high / 2, STEPS_AT, stage);
    board(STEP_WIDTH - 0.3, high - 0.12, (g, w, h) => {
      g.fillStyle = mine ? '#ffcf8a' : '#2a2018'; g.fillRect(0, 0, w, h);
      const ink = mine ? '#20140a' : '#ffcf8a', alone = steps.length === 1;
      g.save(); words(g, alone ? name : String(place), w, h * (alone ? 1 : 0.7), ink); g.restore();
      if (!alone) { g.save(); g.translate(0, h * 0.62); words(g, name, w, Math.min(h * 0.4, 44), ink, 'Arial, sans-serif'); g.restore(); }
    }, x, high / 2, STEPS_AT + 0.96, stage);
    figure.g.position.set(x, high, STEPS_AT);
    stage.add(figure.g);
    figures.push({ ...figure, high });
  });

  const span = Math.max(16, wide * 0.8);
  board(span, 2.4, (g, w, h) => {
    g.fillStyle = level > 1 ? '#7a1f16' : '#2a2018'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#ffcf8a'; g.lineWidth = 8; g.strokeRect(14, 14, w - 28, h - 28);
    words(g, banner.toUpperCase(), w, h, '#ffe2b0');
  }, 0, 8.6, -14.5, stage);
  for (const s of [-1, 1]) box(0.35, 10.2, 0.35, steel, s * (span / 2 + 0.3), 5.1, -14.6, stage);

  const [mine] = steps.filter((s) => s.mine), colours = [...PALETTE, ...(mine ? [mine.spec.livery.base, mine.spec.livery.accent, mine.spec.livery.accent] : [])];
  flakes.forEach((f, i) => {
    Object.assign(f, { x: between(-12, 12), y: between(9, 30), z: between(-5, 12) });
    confetti.setColorAt(i, tint.set(colours[i % colours.length]));
  });
  confetti.instanceColor.needsUpdate = true;
  confetti.count = Math.round(CONFETTI * (level + 1) / 4);
  for (const e of embers) e.life = 0;
}

/** Puts it all away: the models take room on the graphics card. */
export function clearStage() { clear(); }

/** A firework, somewhere over the grandstand. Returns how loud it is. */
function burst() {
  const x = between(-26, 26), y = between(12, 19), z = -34, power = between(8, 13), colour = tint.set(PALETTE[Math.floor(random() * PALETTE.length)]);
  for (let i = 0; i < BURST; i++) {
    const e = embers[nextEmber++ % SPARKS], a = random() * Math.PI * 2, up = between(-1, 1), flat = Math.sqrt(1 - up * up), v = power * between(0.8, 1);
    Object.assign(e, { life: between(1, 1.7), x, y, z, vx: Math.cos(a) * flat * v, vy: up * v, vz: Math.sin(a) * flat * v, r: colour.r, g: colour.g, b: colour.b });
  }
  flash.position.set(x, y, z + 6);
  flash.color.copy(colour);
  flash.intensity = 1500;
  return power / 10;
}

function moveCrowd() {
  people.forEach((p, i) => {
    const up = Math.max(0, Math.sin(time * p.beat + p.phase)) * p.jump;
    at.rotation.set(0, 0, 0);
    at.scale.setScalar(1);
    at.position.set(p.x, p.y + up, p.z);
    at.updateMatrix(); crowd.setMatrixAt(i, at.matrix);
    at.position.y += 0.78;
    at.updateMatrix(); heads.setMatrixAt(i, at.matrix);
  });
  crowd.instanceMatrix.needsUpdate = heads.instanceMatrix.needsUpdate = true;
}

function moveConfetti(dt) {
  flakes.forEach((f, i) => {
    f.y -= f.fall * dt;
    if (f.y < 0) f.y = between(11, 17);
    at.scale.setScalar(1);
    at.position.set(f.x + Math.sin(time + f.phase) * 0.6, f.y, f.z);
    at.rotation.set(time * f.spin + f.phase, f.phase, time * f.spin * 0.7);
    at.updateMatrix(); confetti.setMatrixAt(i, at.matrix);
  });
  confetti.instanceMatrix.needsUpdate = true;
}

function moveSparks(dt) {
  const { position, color } = sparks.geometry.attributes, slow = Math.exp(-1.1 * dt);
  embers.forEach((e, i) => {
    e.life -= dt;
    if (e.life <= 0) { position.setXYZ(i, 0, -999, 0); return; }
    e.vx *= slow; e.vz *= slow; e.vy = e.vy * slow - 3.2 * dt;
    e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt;
    const bright = Math.min(1, e.life);
    position.setXYZ(i, e.x, e.y, e.z);
    color.setXYZ(i, e.r * bright, e.g * bright, e.b * bright);
  });
  position.needsUpdate = color.needsUpdate = true;
  flash.intensity *= Math.exp(-5 * dt);
}

function movePilots() {
  figures.forEach(({ g, arms, trophy, beat, phase, high }, i) => {
    const t = time * beat + phase, hop = Math.max(0, Math.sin(t)) * (i === 0 ? 0.16 : 0.07);
    g.position.y = high + hop;
    g.rotation.y = Math.sin(time * 0.9 + phase) * 0.22;
    if (trophy) {
      // Both hands on the cup, over their head, up and down.
      const lift = 0.1 * Math.sin(t * 0.5);
      for (const [k, s] of [[0, 1], [1, -1]]) arms[k].rotation.set(0, 0, s * (0.03 - lift * 0.25));
      trophy.position.set(0, 2.06 + lift * 0.2, 0);
      trophy.rotation.y = time * 0.6;
    } else arms.forEach((arm, k) => { arm.rotation.z = (k ? -1 : 1) * (k === i % 2 ? 0.35 + 0.35 * Math.sin(t) : 2.75); });
  });
  models.forEach(({ model, place }) => { model.root.position.y = DECK_HEIGHT[place - 1] + 0.07 * Math.sin(time * 1.3 + place * 2); });
}

const CLOSE = 1.4, OUT = 4.2;            // seconds on the pilots before the camera draws back, and how long that takes
/** Close on the pilots, then back until everything is in the picture, then slowly from side to side. */
function moveCamera() {
  camera.aspect = innerWidth / innerHeight;
  const s = THREE.MathUtils.smootherstep(time, CLOSE, CLOSE + OUT), sway = Math.sin(Math.max(0, time - CLOSE) * 0.16);
  const fit = (width) => width / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / camera.aspect;
  const near = Math.max(6.5, fit(figures.length > 1 ? 8.5 : 6)), far = Math.max(16, fit(wide + 1) - 2);
  const away = near + (far - near) * s, turn = -0.32 + 0.32 * s + sway * 0.3;
  camera.position.set(Math.sin(turn) * away + centre * s, 2.3 + 1.5 * s, STEPS_AT + Math.cos(turn) * away - 1.5 * s);
  look.set(centre * s, 2.5 + 1.1 * s, STEPS_AT - 3 * s);
  camera.lookAt(look);
  // The words have the bottom of the screen, so the picture sits above them.
  camera.setViewOffset(innerWidth, innerHeight, 0, innerHeight * (0.03 + 0.09 * s), innerWidth, innerHeight);
}

/** Moves everything on and draws it. onBurst(strength): a firework went off. */
export function drawStage(dt, onBurst) {
  time += dt;
  if (level > 1 && (burstIn -= dt) <= 0) {
    burstIn = level > 2 ? between(0.25, 0.9) : between(0.8, 1.9);
    onBurst(burst());
  }
  moveCrowd();
  moveConfetti(dt);
  moveSparks(dt);
  movePilots();
  moveCamera();
  renderer.render(scene, camera);
}
