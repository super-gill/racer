/**
 * The two thrust levers standing in the cockpit, and the driver's gloved hands on them. Each lever is where
 * the race has that engine's lever, whoever is moving it: push it away for power, pull it back past the
 * middle for reverse. The thumbs press the button on top of the lever for the afterburner.
 *
 * Placed from the driver's eye like the dashboard (x right, y up, -z ahead), whose body carries them.
 */
import * as THREE from 'three';
import { clamp, damp } from '../shared/utils.js';

const PIVOT_Y = -0.74, PIVOT_Z = -0.65, ARM = 0.4;   // a lever swings about a point under the floor of the view
const SIGHT = 0.82;              // each lever stays on a line from the eye that is this far out per unit ahead, clear of the dials
const SWING = 0.33;              // radians at full power
const PULL = 0.2;                // and at full reverse
const FOLLOW = 22;               // how fast a hand moves its lever, so a tapped key isn't a jump
const ELBOW = new THREE.Vector3(-0.08, -0.36, 0.26);   // from the hand: down and back, out of view

const steel = new THREE.MeshStandardMaterial({ color: 0xb5aca0, emissive: 0x2a2621, metalness: 0.7, roughness: 0.4 });
const rubber = new THREE.MeshStandardMaterial({ color: 0x1b1612, roughness: 0.9 });
const leather = new THREE.MeshStandardMaterial({ color: 0x55504a, emissive: 0x15120f, roughness: 0.7 });
const trim = new THREE.MeshStandardMaterial({ color: 0xb4662a, emissive: 0x24120a, roughness: 0.85 });
const cloth = new THREE.MeshStandardMaterial({ color: 0xa8946c, emissive: 0x1f1a12, roughness: 0.95 });
const button = new THREE.MeshStandardMaterial({ color: 0xc23a1a, emissive: 0x3a0f06, roughness: 0.5 });

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

/** A rounded limb from one point to another. */
function limb(group, from, to, radius, material) {
  _a.set(from[0], from[1], from[2]); _b.set(to[0], to[1], to[2]);
  const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(radius, _a.distanceTo(_b), 5, 12), material);
  mesh.position.copy(_a).add(_b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(UP, _b.sub(_a).normalize());
  group.add(mesh);
  return mesh;
}

/**
 * A gloved fist over a bar that runs left to right through the origin, seen from behind. inner: which way the
 * thumb is, -1 left (a right hand) or 1.
 */
function buildHand(inner) {
  const hand = new THREE.Group();
  // Back of the hand, sloping up from the wrist to the knuckles.
  const back = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), leather);
  back.scale.set(0.043, 0.02, 0.046);
  back.position.set(0, 0.014, 0.03);
  back.rotation.x = 0.35;
  hand.add(back);
  // Fingers: knuckle, over the bar, and down the far side. The little finger, on the outside, is the smallest.
  for (let i = 0; i < 4; i++) {
    const x = inner * (0.03 - i * 0.02), size = [0.0102, 0.0108, 0.0104, 0.009][i], high = [0.024, 0.027, 0.025, 0.019][i];
    limb(hand, [x, high, 0.004], [x, high - 0.004, -0.02], size, leather);
    limb(hand, [x, high - 0.004, -0.02], [x, -0.012, -0.024], size * 0.94, leather);
    const knuckle = new THREE.Mesh(new THREE.SphereGeometry(size * 1.12, 10, 8), trim);
    knuckle.position.set(x, high + 0.002, 0.004);
    hand.add(knuckle);
  }
  // Thumb, along the inner side to the button.
  const thumb = new THREE.Group();
  limb(thumb, [inner * 0.034, 0.004, 0.04], [inner * 0.052, 0.012, 0.022], 0.0125, leather);
  limb(thumb, [inner * 0.052, 0.012, 0.022], [inner * 0.063, 0.031, 0.004], 0.0105, leather);
  hand.add(thumb);
  return { hand, thumb };
}

/** Forearm: a glove's gauntlet over a sleeve, running back to an elbow out of view. */
function buildArm(outer) {
  const arm = new THREE.Group(), long = ELBOW.length();
  const tube = (r0, r1, from, to, material) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, (to - from) * long, 18, 1, true).translate(0, ((from + to) / 2) * long, 0), material);
    material.side = THREE.DoubleSide;
    arm.add(mesh);
  };
  tube(0.025, 0.029, 0.02, 0.12, leather);
  tube(0.029, 0.043, 0.12, 0.26, leather);
  tube(0.034, 0.05, 0.22, 1, cloth);
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.0285, 0.0045, 8, 24).rotateX(Math.PI / 2).translate(0, 0.12 * long, 0), trim);
  const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.043, 0.0035, 8, 28).rotateX(Math.PI / 2).translate(0, 0.26 * long, 0), trim);
  arm.add(strap, cuff);
  arm.position.set(0, 0.002, 0.062);
  arm.quaternion.setFromUnitVectors(UP, _a.set(outer * ELBOW.x, ELBOW.y, ELBOW.z).normalize());
  return arm;
}

/** Both levers with their hands, for the dashboard to carry. */
export const controls = new THREE.Group();
const HAND = 1.2;                // drawn a little larger than life, to read at a glance

const levers = [-1, 1].map((side) => {
  const at = new THREE.Group();                    // the grip, which stays level as the lever swings
  controls.add(at);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.013, ARM, 14).translate(-side * 0.066, 0.01 - ARM / 2, 0), steel);
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.0155, 0.0135, 0.034, 16).translate(-side * 0.066, 0, 0), rubber);
  const bar = new THREE.Mesh(new THREE.CapsuleGeometry(0.0125, 0.094, 5, 14).rotateZ(Math.PI / 2), rubber);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.0095, 0.01, 16), button);
  cap.position.set(-side * 0.066, 0.019, 0);
  const { hand, thumb } = buildHand(-side);
  at.scale.setScalar(HAND);
  at.add(shaft, head, bar, cap, hand, buildArm(side));
  return { side, at, shaft, cap, thumb, shown: 0, press: 0 };
});

/** Puts on a maker's gloves and overalls (cockpitTrim.js). */
export function wearGloves(colors) { leather.color.set(colors.leather); trim.color.set(colors.trim); cloth.color.set(colors.cloth); }

/** Moves the hands. burning: whether each engine's afterburner is lit. */
export function moveHands(pod, dt) {
  const { left, right } = pod.levers, { engineL, engineR } = pod.components;
  for (const lever of levers) {
    const engine = lever.side < 0 ? engineL : engineR;
    lever.shown = damp(lever.shown, clamp(lever.side < 0 ? left : right, -1, 1), FOLLOW, dt);
    lever.press = damp(lever.press, engine.afterburner > 0.3 ? 1 : 0, FOLLOW, dt);
    const swing = lever.shown * (lever.shown > 0 ? SWING : PULL);
    const y = PIVOT_Y + ARM * Math.cos(swing), z = PIVOT_Z - ARM * Math.sin(swing);
    lever.at.position.set(lever.side * SIGHT * -z, y, z);
    lever.shaft.rotation.x = -swing;
    lever.thumb.position.y = 0.006 * (1 - lever.press);
    lever.cap.position.y = 0.019 - 0.003 * lever.press;
  }
}
