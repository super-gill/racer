/**
 * How the course hazards look (hazards.js): the stones of the rock gardens, the falling rocks with the
 * shadow that warns of them, and the furnace vents. The world builder (scene.js) calls buildHazards for
 * each track; updateHazardView then moves the rocks and fires the vents every frame. It reads only the
 * race clock, as the simulation does, so what you see is what hits you.
 */
import * as THREE from 'three';
import { track, courseLo, courseHi, gardens, vents, rockfalls, indexDelta, wrapIndex } from '../shared/track.js';
import { rockfallAt, ventAt } from '../shared/hazards.js';
import { SAMPLE_SPACING } from '../shared/config.js';
import { lerp, randRange } from '../shared/utils.js';

/** Vents and dust further from the camera than this are not worth any particles. */
const PARTICLE_RANGE = 380;
const GRATE_COLD = new THREE.Color(0x5a2410), GRATE_HOT = new THREE.Color(0xff7a22);

let rocks = [], grates = [];

/** Where a point of the main track is in the world. */
const spot = (index, lateral) => {
  const p = track.pts[wrapIndex(index)];
  return { x: p.x + p.nx * lateral, z: p.y + p.ny * lateral };
};

/**
 * Builds the hazards of the loaded track. add puts an object in the world, surface lays a strip on the
 * road (scene.js buildTrackSurface), range is the world's repeatable random.
 */
export function buildHazards({ look, add, surface, texture, range }) {
  rocks = []; grates = [];
  buildGardens({ look, add, surface, texture, range });
  for (const v of vents) grates.push(buildVent(v, { add, surface }));
  for (const r of rockfalls) rocks.push(buildRockfall(r, { look, add, range }));
}

/** How solid a garden's loose ground is at a sample and lateral: it thins out just inside its edges, except along the side of the road. */
const scattered = (g, length) => (i, lat) => {
  const p = track.pts[i], along = indexDelta(g.from, i) * SAMPLE_SPACING;
  const open = (side) => (side > 0 ? courseHi[i] - g.hi : g.lo - courseLo[i]) > 2;
  const edge = Math.min(along, length * SAMPLE_SPACING - along, open(-1) ? lat - g.lo : 9, open(1) ? g.hi - lat : 9);
  const rough = 0.5 + 0.5 * Math.sin(p.dist * 0.9 + lat * 1.3) * Math.sin(p.dist * 0.37 - lat * 2.1);
  return Math.max(0, Math.min(1, (edge - rough * 1.5) / 2.5));
};

/** Loose ground under the patch and stones all over it. */
function buildGardens({ look, add, surface, texture, range }) {
  if (!gardens.length) return;
  const material = new THREE.MeshStandardMaterial({ color: look.rock, flatShading: true, roughness: 0.95 });
  const ground = texture();
  for (const g of gardens) {
    const length = indexDelta(g.from, g.to);
    surface(ground, { rows: [g.from, g.from + length], lift: 0.05, layer: 3, uScale: 1 / 24, edges: () => [g.lo, g.hi], step: 1.5, fade: scattered(g, length) });
    const count = Math.round(length * SAMPLE_SPACING * (g.hi - g.lo) / 16);
    const mesh = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), material, count);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    for (let k = 0; k < count; k++) {
      const index = g.from + Math.floor(range(0, length)), p = track.pts[wrapIndex(index)], along = range(0, SAMPLE_SPACING);
      const at = spot(index, range(g.lo + 1, g.hi - 1)), x = at.x + p.tx * along, z = at.z + p.ty * along;
      const s = range(0.35, 1.3);
      mesh.setMatrixAt(k, m.compose(new THREE.Vector3(x, s * 0.2, z), q.setFromAxisAngle(up, range(0, Math.PI)), new THREE.Vector3(s, s * 0.6, s)));
    }
    mesh.computeBoundingSphere();
    mesh.receiveShadow = true;
    add(mesh);
  }
}

/** Dark grating with glowing slots across it; the slots light up as the vent builds to a blast. */
function buildVent(v, { add, surface }) {
  const length = indexDelta(v.from, v.to);
  surface(null, { rows: [v.from, v.from + length], lift: 0.05, layer: 3, edges: () => [v.lo, v.hi],
    material: new THREE.MeshStandardMaterial({ color: 0x3d3531, metalness: 0.5, roughness: 0.6, side: THREE.DoubleSide }) });
  const slots = new THREE.MeshBasicMaterial({ color: GRATE_COLD.clone(), polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -20 });
  const width = v.hi - v.lo;
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1.1, 0.12, width - 2), slots, length + 1);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  for (let k = 0; k <= length; k++) {
    const { x, z } = spot(v.from + k, (v.lo + v.hi) / 2);
    mesh.setMatrixAt(k, m.compose(new THREE.Vector3(x, 0.09, z), q.setFromAxisAngle(up, -track.pts[wrapIndex(v.from + k)].angle), one));
  }
  mesh.computeBoundingSphere();
  add(mesh);
  return { v, slots, length, centre: spot(v.from + Math.round(length / 2), (v.lo + v.hi) / 2) };
}

/** The boulder, the shadow that grows under it, and a scar of old debris that marks the spot when it is clear. */
function buildRockfall(r, { look, add, range }) {
  const material = new THREE.MeshStandardMaterial({ color: look.rock, flatShading: true, roughness: 0.9 });
  const rock = add(new THREE.Mesh(new THREE.DodecahedronGeometry(r.radius, 0), material));
  rock.castShadow = rock.receiveShadow = true;
  const flat = (radius, color, opacity, layer) => {
    const mesh = add(new THREE.Mesh(new THREE.CircleGeometry(radius, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
      color, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -layer, polygonOffsetUnits: -4 * layer })));
    mesh.position.set(r.x, 0.06 + layer * 0.01, r.y);
    return mesh;
  };
  flat(r.radius * 1.7, 0x3a281c, 0.35, 3);
  const shadow = flat(r.radius * 1.25, 0x0c0705, 0, 4);
  for (let k = 0; k < 9; k++) {
    const a = range(0, Math.PI * 2), d = r.radius * range(1.1, 1.8), s = range(0.25, 0.6);
    const chip = add(new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), material));
    chip.position.set(r.x + Math.cos(a) * d, s * 0.3, r.y + Math.sin(a) * d);
  }
  return { r, rock, shadow, spin: range(1, 3), state: 'clear' };
}

/**
 * Moves the rocks and fires the vents. time: the race clock; dt: seconds since the last frame (0 when paused).
 * fx: { particles, COLORS } from effects.js, handed in because effects.js needs the scene, which is built with this module.
 */
export function updateHazardView(time, dt, camera, fx) {
  for (const o of rocks) {
    const { state, u, z } = rockfallAt(o.r, time);
    const { rock, shadow, r } = o;
    rock.visible = state !== 'clear';
    rock.scale.set(1, 1, 1).multiplyScalar(state === 'crumbling' ? Math.max(0.05, 1 - u) : 1);
    rock.position.set(r.x, z + r.radius * (state === 'crumbling' ? 0.7 * (1 - u) : 0.7), r.y);
    if (state === 'falling') rock.rotation.set(time * o.spin, time, 0);
    // The shadow: faint and wide while the rock is high, small and dark as it lands.
    shadow.visible = state === 'falling' || state === 'down';
    const s = state === 'falling' ? lerp(1.9, 1, u) : 1;
    shadow.scale.set(s, 1, s);
    shadow.material.opacity = state === 'falling' ? lerp(0.25, 0.75, u) : 0.5;
    if (state === 'crumbling' && o.state !== 'crumbling' && dt > 0) puff(r.x, r.y, r.radius, camera, fx);
    o.state = state;
  }
  const { particles, COLORS } = fx;
  for (const g of grates) {
    const { on, warning } = ventAt(g.v, time);
    g.slots.color.copy(GRATE_COLD).lerp(GRATE_HOT, warning);
    if (dt <= 0 || (!on && warning <= 0) || Math.hypot(g.centre.x - camera.position.x, g.centre.z - camera.position.z) > PARTICLE_RANGE) continue;
    // A wall of hot air and sparks while it blasts, a few licks of heat while it builds.
    const count = (on ? 3 : 0.8) * Math.min(2, dt * 60);
    for (let k = Math.floor(count + Math.random()); k > 0; k--) {
      const { x, z } = spot(g.v.from + Math.floor(Math.random() * (g.length + 1)), randRange(g.v.lo + 1, g.v.hi - 1));
      particles.spawn(x, 0.4, z, randRange(-1.5, 1.5), on ? randRange(14, 26) : randRange(2, 5), randRange(-1.5, 1.5),
        { size: on ? randRange(1.4, 2.6) : 0.7, grow: on ? 4 : 1, life: randRange(0.35, 0.7), color: Math.random() < 0.5 ? COLORS.fire : COLORS.exhaust, alpha: on ? 0.4 : 0.35, drag: 1 });
    }
  }
}

function puff(x, z, radius, camera, { particles, COLORS }) {
  if (Math.hypot(x - camera.position.x, z - camera.position.z) > PARTICLE_RANGE) return;
  for (let k = 0; k < 14; k++) {
    const a = Math.random() * Math.PI * 2;
    particles.spawn(x, radius * 0.5, z, Math.cos(a) * 6, randRange(1, 5), Math.sin(a) * 6,
      { size: randRange(1.5, 3), grow: 4, life: randRange(0.7, 1.4), color: COLORS.dust, alpha: 0.45 });
  }
}
