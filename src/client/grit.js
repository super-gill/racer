/**
 * Small, hard things that fly about up close: grit thrown up off rough ground, sparks and chips off a wall,
 * sparks and scraps of bodywork when two pods touch. Made to be seen from the cockpit, where the big soft
 * puffs of effects.js fade out so they don't hide the road.
 *
 * Grit, sparks and a little dust are one draw call: flat streaks stretched along the way they move past the
 * camera, as a film camera would smear them. The scraps are a second one. Everything is short-lived and in
 * pools with a fixed limit, so a pile-up costs no more than one hard hit. Visual only.
 */
import * as THREE from 'three';
import { renderer, scene, camera } from './scene.js';
import { COLORS } from './effects.js';
import { client } from './state.js';
import { trackInfo } from '../shared/track.js';
import { tuning } from '../shared/tuning.js';
import { clamp, randRange } from '../shared/utils.js';

const MAX_BITS = 900, MAX_SCRAPS = 60;
const MAX_DUST = 36;             // see-through puffs are the only costly part up close, so few of them, and small
const NEAR_RANGE = 70, FAR_RANGE = 220;       // from the pod you are watching: all of it, then a third of it, then none
const SHUTTER = 1 / 55;          // seconds of movement each streak shows
const GRAVITY = 26;
const SPARK = 1, GRIT = 0, DUST = 2;

/** How much of an effect to make at a point: 1 near the pod you are watching, less further off, 0 out of sight. */
function share(x, z) {
  const from = client.followed;
  const away = from ? Math.hypot(x - from.x, z - from.y) : Infinity;
  return away < NEAR_RANGE ? 1 : away < FAR_RANGE ? 0.35 : 0;
}

/** A whole number of things from a fraction: 2.3 is 2, and 3 three times in ten. */
const some = (n) => Math.floor(n + Math.random());

/* ---------- Grit, sparks and dust ---------- */

// The live ones are kept together at the front of these lists, so only they are moved and sent to the graphics card.
let live = 0, dustLive = 0;
const position = new Float32Array(MAX_BITS * 3), velocity = new Float32Array(MAX_BITS * 3);
const color = new Float32Array(MAX_BITS * 4);                          // red, green, blue, how solid
const shape = new Float32Array(MAX_BITS * 2);                          // width, kind
const life = new Float32Array(MAX_BITS), fullLife = new Float32Array(MAX_BITS), solid = new Float32Array(MAX_BITS);

const geometry = new THREE.InstancedBufferGeometry();
geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3));
geometry.setIndex([0, 1, 2, 0, 2, 3]);
const sent = Object.entries({ aPosition: [position, 3], aVelocity: [velocity, 3], aColor: [color, 4], aShape: [shape, 2] }).map(([name, [list, size]]) => {
  const attribute = new THREE.InstancedBufferAttribute(/** @type {Float32Array} */ (list), /** @type {number} */ (size)).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute(name, attribute);
  return attribute;
});

const uniforms = { uCamera: { value: new THREE.Vector3() }, uScreen: { value: new THREE.Vector2(1, 1) }, uNear: { value: 1 } };
const bits = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
  uniforms,
  transparent: true,
  depthWrite: false,
  premultipliedAlpha: true,       // lets sparks add light and grit cover, in the same draw call
  side: THREE.DoubleSide,
  vertexShader: `
    attribute vec3 aPosition, aVelocity; attribute vec4 aColor; attribute vec2 aShape;
    uniform vec3 uCamera; uniform vec2 uScreen; uniform float uNear;
    varying vec4 vColor; varying vec2 vAt; varying float vKind;
    void main() {
      vKind = aShape.y; vColor = aColor;
      bool dust = vKind > 1.5;
      vec3 head = (viewMatrix * vec4(aPosition, 1.0)).xyz;
      vec3 smear = mat3(viewMatrix) * (aVelocity - uCamera) * ${SHUTTER.toFixed(5)};
      smear *= min(1.0, 2.5 / max(length(smear), 0.001)) * (vKind > 0.5 ? dust ? 0.3 : 1.2 : 0.65);
      vec3 tail = head - smear * clamp(-head.z / 20.0, 1.0, 2.0);
      if (aColor.a <= 0.0 || max(head.z, tail.z) > -uNear * 1.1) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      vec4 a = projectionMatrix * vec4(head, 1.0), b = projectionMatrix * vec4(tail, 1.0);
      vec2 along = (b.xy / b.w - a.xy / a.w) * uScreen;             // in half pixels
      float reach = length(along);
      along = reach > 0.01 ? along / reach : vec2(1.0, 0.0);
      // Never thinner than a pixel (fainter instead), nor so wide up close that it fills the view.
      // Seen from a chase camera, larger than life: at true size they are lost.
      float wide = aShape.x * (dust ? 1.0 : clamp(a.w / 12.0, 1.0, 3.5)) * projectionMatrix[1][1] * uScreen.y / a.w;
      float drawn = clamp(wide, 1.7, uScreen.y * (dust ? 0.3 : 0.03));
      vColor.a *= min(1.0, 0.35 + wide / 1.7) * (dust ? 1.0 - smoothstep(0.25, 0.6, wide / uScreen.y) : 1.0);
      vec4 end = mix(a, b, position.x);
      vec2 out2 = (vec2(-along.y, along.x) * position.y + along * (position.x * 2.0 - 1.0)) * drawn;
      end.xy += out2 / uScreen * end.w;
      gl_Position = end;
      vAt = position.xy;
    }`,
  fragmentShader: `
    varying vec4 vColor; varying vec2 vAt; varying float vKind;
    void main() {
      float a = vColor.a;
      if (vKind > 1.5) a *= smoothstep(1.0, 0.0, length(vec2(vAt.x * 2.0 - 1.0, vAt.y)));
      else a *= (1.0 - smoothstep(0.5, 1.0, abs(vAt.y) / (1.0 - 0.7 * vAt.x))) * (1.0 - vAt.x * 0.8);
      if (a <= 0.004) discard;
      gl_FragColor = vec4(vColor.rgb * a, vKind > 0.5 && vKind < 1.5 ? a * 0.55 : a);
    }`,
}));
bits.frustumCulled = false;
bits.renderOrder = 1;            // over the dust clouds
scene.add(bits);

function spawn(kind, x, y, z, vx, vy, vz, size, seconds, rgb, alpha) {
  if (kind === DUST && dustLive >= MAX_DUST) return;
  let i = live;
  if (live < MAX_BITS) live++;
  else i = Math.floor(Math.random() * MAX_BITS);        // full: something already flying gives way
  if (kind === DUST) dustLive++;
  position[i * 3] = x; position[i * 3 + 1] = y; position[i * 3 + 2] = z;
  velocity[i * 3] = vx; velocity[i * 3 + 1] = vy; velocity[i * 3 + 2] = vz;
  color[i * 4] = rgb[0]; color[i * 4 + 1] = rgb[1]; color[i * 4 + 2] = rgb[2]; color[i * 4 + 3] = alpha;
  shape[i * 2] = size; shape[i * 2 + 1] = kind;
  life[i] = fullLife[i] = seconds; solid[i] = alpha;
}

function moveBits(dt) {
  dustLive = 0;
  for (let i = 0; i < live; i++) {
    life[i] -= dt;
    if (life[i] <= 0) {                                 // the last one takes its place
      const last = --live;
      if (i < last) {
        position.copyWithin(i * 3, last * 3, last * 3 + 3); velocity.copyWithin(i * 3, last * 3, last * 3 + 3);
        color.copyWithin(i * 4, last * 4, last * 4 + 4); shape.copyWithin(i * 2, last * 2, last * 2 + 2);
        life[i] = life[last]; fullLife[i] = fullLife[last]; solid[i] = solid[last];
      }
      i--;
      continue;
    }
    const k = i * 3, dust = shape[i * 2 + 1] === DUST;
    if (dust) { dustLive++; shape[i * 2] += 2.5 * dt; }
    else {
      velocity[k + 1] -= GRAVITY * dt;
      if (position[k + 1] < 0.08 && velocity[k + 1] < 0) {        // skips off the ground
        velocity[k] *= 0.6; velocity[k + 1] *= -0.35; velocity[k + 2] *= 0.6;
      }
    }
    position[k] += velocity[k] * dt; position[k + 1] += velocity[k + 1] * dt; position[k + 2] += velocity[k + 2] * dt;
    color[i * 4 + 3] = solid[i] * Math.min(1, 2 * life[i] / fullLife[i]);
  }
  for (const attribute of sent) {
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(0, Math.max(1, live) * attribute.itemSize);
    attribute.needsUpdate = true;
  }
  // Always at least one, drawn as nothing: the shader is then ready before the first hit, not built during it.
  if (!live) color[3] = 0;
  geometry.instanceCount = Math.max(1, live);
}

/* ---------- Scraps: chips of rock, bits of bodywork ---------- */

const scraps = [];
const scrapMesh = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.2, flatShading: true }), MAX_SCRAPS);
scrapMesh.frustumCulled = false;
const _c = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
scrapMesh.setColorAt(0, _c);
scene.add(scrapMesh);

/** flat: a torn bit of plate rather than a lump. */
function scrap(x, y, z, vx, vy, vz, size, tint, flat) {
  size *= clamp(camera.position.distanceTo(_p.set(x, y, z)) / 15, 1, 2.5);      // larger than life from a chase camera, like the grit
  if (scraps.length >= MAX_SCRAPS) scraps.shift();
  scraps.push({ x, y, z, vx, vy, vz, size, tint, thin: flat ? 0.25 : 0.8, rx: randRange(0, 6), rz: randRange(0, 6), spin: randRange(-16, 16), roll: randRange(-16, 16), life: randRange(1.1, 2) });
}

function moveScraps(dt) {
  for (let i = scraps.length - 1; i >= 0; i--) {
    const s = scraps[i];
    s.life -= dt;
    if (s.life <= 0) { scraps.splice(i, 1); continue; }
    s.vy -= GRAVITY * dt;
    s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
    if (s.y < s.size * 0.4 && s.vy < 0) {
      s.y = s.size * 0.4;
      s.vx *= 0.6; s.vy *= -0.35; s.vz *= 0.6; s.spin *= 0.6; s.roll *= 0.6;
    }
    s.rx += s.spin * dt; s.rz += s.roll * dt;
  }
  scraps.forEach((s, i) => {
    const size = s.size * Math.min(1, s.life * 4);      // shrinks away rather than popping out
    scrapMesh.setMatrixAt(i, _m.compose(_p.set(s.x, s.y, s.z), _q.setFromEuler(_e.set(s.rx, 0, s.rz)), _s.set(size, size * s.thin, size)));
    scrapMesh.setColorAt(i, s.tint);
  });
  if (!scraps.length) scrapMesh.setMatrixAt(0, _m.makeScale(0, 0, 0));   // as above: ready before it is needed
  scrapMesh.count = Math.max(1, scraps.length);
  scrapMesh.instanceMatrix.needsUpdate = true;
  scrapMesh.instanceColor.needsUpdate = true;
}

/* ---------- What throws them up ---------- */

const METAL = new THREE.Color(0x8d8577);
const wallTint = () => {
  const { wallLow, wallHigh } = trackInfo.look, t = Math.random();
  return wallLow.map((c, i) => c + (wallHigh[i] - c) * t);
};
const _rgb = { r: 0, g: 0, b: 0 };
const rockTint = () => { _c.set(trackInfo.look.rock).getRGB(_rgb, THREE.SRGBColorSpace); return [_rgb.r, _rgb.g, _rgb.b]; };
const shaded = (rgb) => { const t = randRange(0.55, 1); return rgb.map((c) => c * t); };

const lastHit = new WeakMap();   // pod to when it last hit something, so grinding along a wall is a stream and not a wall of sparks
let clock = 0;

export const grit = {
  /** Stones and dirt kicked up from under a pod's engine at x, z. amount: how many, on average. */
  kickUp(x, z, vx, vz, amount) {
    amount *= share(x, z);
    for (let n = some(amount); n > 0; n--) {
      // Slower than the pod that kicked them up, so from the seat they come at you.
      const keep = randRange(0.3, 0.75);
      spawn(GRIT, x + randRange(-1.2, 1.2), 0.15, z + randRange(-1.2, 1.2), vx * keep + randRange(-6, 6), randRange(5, 18), vz * keep + randRange(-6, 6),
        randRange(0.02, 0.085), randRange(0.35, 0.7), shaded(Math.random() < 0.35 ? COLORS.dust : rockTint()), 0.95);
    }
    for (let n = some(amount * 0.08); n > 0; n--) {
      const keep = randRange(0.4, 0.7);
      spawn(DUST, x, 0.5, z, vx * keep + randRange(-3, 3), randRange(3, 8), vz * keep + randRange(-3, 3), randRange(0.3, 0.6), randRange(0.25, 0.45), COLORS.dust, 0.3);
    }
  },

  /** A pod hit a wall or a rock ('impact' event, kind 'wall' or 'rock'), or another pod (kind 'pod'). */
  impact({ pod, other, x, y, strength, kind }) {
    const near = share(x, y);
    if (!near) return;
    const again = clock - (lastHit.get(pod) ?? -1) < 0.1;
    lastHit.set(pod, clock);
    const hard = clamp(strength / 22, 0.25, 1), amount = near * hard * (again ? 0.25 : 1);
    // Off the wall is square to the pod's side; everything also carries on the way the pod is going.
    const fx = Math.cos(pod.heading), fy = Math.sin(pod.heading);
    const side = Math.sign((pod.x - x) * -fy + (pod.y - y) * fx) || 1, nx = -fy * side, ny = fx * side;
    const height = (pod.z ?? 0) + tuning.hoverHeight;
    const fling = (carry, off, up) => {
      const keep = randRange(carry * 0.6, carry), out = randRange(-0.2, 1) * off;
      return [pod.vx * keep + nx * out + randRange(-4, 4), randRange(-2, up), pod.vy * keep + ny * out + randRange(-4, 4)];
    };
    const at = () => [x + randRange(-0.3, 0.3), Math.max(0.2, height + randRange(-0.7, 0.7)), y + randRange(-0.3, 0.3)];
    for (let n = some(45 * amount); n > 0; n--) {
      const [vx, vy, vz] = fling(0.95, 14, 13), [px, py, pz] = at();
      spawn(SPARK, px, py, pz, vx, vy, vz, randRange(0.02, 0.05), randRange(0.2, 0.6), Math.random() < 0.3 ? COLORS.boost : COLORS.spark, 1);
    }
    if (kind === 'pod') {
      // Paint and plate off either pod.
      for (let n = strength > 10 ? some(5 * amount) : 0; n > 0; n--) {
        const [vx, vy, vz] = fling(0.85, 7, 12), [px, py, pz] = at();
        const { base } = (other && Math.random() < 0.5 ? other : pod).spec.livery;
        scrap(px, py, pz, vx, vy, vz, randRange(0.08, 0.2), Math.random() < 0.4 ? METAL : new THREE.Color(base), true);
      }
      return;
    }
    const stone = () => (kind === 'wall' ? wallTint() : rockTint());
    for (let n = some(40 * amount); n > 0; n--) {
      const [vx, vy, vz] = fling(0.8, 12, 12), [px, py, pz] = at();
      spawn(GRIT, px, py, pz, vx, vy, vz, randRange(0.03, 0.09), randRange(0.35, 0.8), shaded(stone()), 0.95);
    }
    for (let n = some(6 * amount); n > 0; n--) {
      const [vx, vy, vz] = fling(0.7, 6, 5), [px, py, pz] = at();
      spawn(DUST, px, py, pz, vx, vy, vz, randRange(0.4, 0.8), randRange(0.3, 0.55), stone(), 0.35);
    }
    for (let n = strength > 8 ? some(7 * amount) : 0; n > 0; n--) {
      const [vx, vy, vz] = fling(0.75, 9, 13), [px, py, pz] = at();
      if (Math.random() < 0.65) scrap(px, py, pz, vx, vy, vz, randRange(0.08, 0.26), new THREE.Color().setRGB(.../** @type {[number, number, number]} */ (shaded(stone())), THREE.SRGBColorSpace), false);
      else scrap(px, py, pz, vx, vy, vz, randRange(0.08, 0.2), Math.random() < 0.5 ? METAL : new THREE.Color(pod.spec.livery.base), true);
    }
  },

  /** Something dragging along the ground at x, z: sparks and dirt. amount: how many, on average. */
  scrape(x, z, vx, vz, amount) {
    amount *= share(x, z);
    for (let n = some(amount); n > 0; n--) {
      const keep = randRange(0.4, 0.95);
      spawn(SPARK, x + randRange(-0.5, 0.5), 0.15, z + randRange(-0.5, 0.5), vx * keep + randRange(-5, 5), randRange(1, 9), vz * keep + randRange(-5, 5),
        randRange(0.02, 0.045), randRange(0.15, 0.5), Math.random() < 0.3 ? COLORS.boost : COLORS.spark, 1);
    }
    this.kickUp(x, z, vx, vz, amount * 0.6);
  },

  /** Something dug into the ground at x, z: clods of it thrown up. amount: how many, on average. */
  clods(x, z, vx, vz, amount) {
    for (let n = some(amount * share(x, z)); n > 0; n--) {
      const keep = randRange(0.35, 0.8);
      scrap(x + randRange(-0.4, 0.4), 0.2, z + randRange(-0.4, 0.4), vx * keep + randRange(-6, 6), randRange(5, 14), vz * keep + randRange(-6, 6),
        randRange(0.06, 0.2), new THREE.Color().setRGB(.../** @type {[number, number, number]} */ (shaded(Math.random() < 0.5 ? COLORS.dust : rockTint())), THREE.SRGBColorSpace), false);
    }
  },

  /** A pod came down on the ground after a jump, or a boulder did: stones out in a ring. */
  thump(x, z, vx, vz, amount) {
    for (let n = some(amount * share(x, z)); n > 0; n--) {
      const a = randRange(0, Math.PI * 2), s = randRange(4, 16), keep = randRange(0.4, 0.8);
      spawn(GRIT, x + Math.cos(a) * 2, 0.2, z + Math.sin(a) * 2, vx * keep + Math.cos(a) * s, randRange(5, 14), vz * keep + Math.sin(a) * s,
        randRange(0.03, 0.09), randRange(0.4, 0.8), shaded(COLORS.dirt), 0.95);
    }
  },

  /** Torn bodywork off a pod that has just wrecked, on top of its big pieces (podView.js). */
  wreck(pod, vx, vy) {
    for (let n = some(14 * share(pod.x, pod.y)); n > 0; n--) {
      const keep = randRange(0.3, 0.7);
      scrap(pod.x + randRange(-2, 2), randRange(1, 2.5), pod.y + randRange(-2, 2), vx * keep + randRange(-14, 14), randRange(5, 18), vy * keep + randRange(-14, 14),
        randRange(0.12, 0.35), Math.random() < 0.5 ? METAL : new THREE.Color(pod.spec.livery.base), true);
    }
  },

  /** Moves everything on. Runs once per drawn frame, after the camera has moved. */
  update(dt) {
    renderer.getDrawingBufferSize(uniforms.uScreen.value);
    uniforms.uNear.value = camera.near;
    if (dt <= 0) return;                                // paused: it all hangs where it is
    clock += dt;
    const speed = uniforms.uCamera.value.copy(camera.position).sub(lastCamera).divideScalar(dt);
    if (speed.lengthSq() > 250 ** 2) speed.set(0, 0, 0);      // the camera cut to somewhere else
    lastCamera.copy(camera.position);
    moveBits(dt);
    moveScraps(dt);
  },

  /** Nothing in the air: a new race. */
  clear() { life.fill(0); scraps.length = 0; },

  /** How much is in the air, for tests. */
  count: () => ({ bits: live, dust: dustLive, scraps: scraps.length }),
};
const lastCamera = new THREE.Vector3();
