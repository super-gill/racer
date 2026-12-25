/**
 * Where a pod's engines and cockpit touch the ground, and keeping them from sinking into it.
 *
 * The simulation holds a pod at one height. The bank, the roll of the engine pair in a hard turn, the bucking and a nose
 * dipping after a jump are all looks (podRig.js, podView.js), and between them they can put an engine through the ground.
 * Here it is held up at the surface instead, a hand's depth into it, and podView.js draws the scrape: the sparks, the dirt
 * and the scar it leaves (scrape.js). Looks only, like everything it corrects.
 *
 * Each part is stood in for by the few points that stick out furthest, found once when the pod is built, so finding the
 * lowest of them each frame costs next to nothing.
 */
import * as THREE from 'three';

const DIG = 0.14;                // units: the deepest a part is drawn into the ground, however hard it is pushed down
const ROUND = 24, TIPS = [-0.3, 0, 0.3];      // directions looked in: round the part, at each of these tips of the nose

const _v = new THREE.Vector3(), _m = new THREE.Matrix4(), _inverse = new THREE.Matrix4(), _pod = new THREE.Matrix4();

/** The points of a part (in its own frame) that can be the lowest, whichever way up it is. leave: groups not to count. */
function outermost(group, leave = []) {
  const ways = TIPS.flatMap((tip) => Array.from({ length: ROUND }, (_, i) => {
    const a = (i / ROUND) * Math.PI * 2;
    return { x: tip, y: Math.cos(a), z: Math.sin(a), far: -Infinity, at: new THREE.Vector3() };
  }));
  group.updateWorldMatrix(true, true);
  _inverse.copy(group.matrixWorld).invert();
  const look = (/** @type {any} */ o) => {
    if (leave.includes(o)) return;
    if (o.isMesh && !o.userData.noShadow && o.material.blending !== THREE.AdditiveBlending) {       // not the flames
      const spots = o.geometry.attributes.position;
      _m.multiplyMatrices(_inverse, o.matrixWorld);
      for (let i = 0; i < spots.count; i++) {
        _v.fromBufferAttribute(spots, i).applyMatrix4(_m);
        for (const w of ways) {
          const far = w.x * _v.x + w.y * _v.y + w.z * _v.z;
          if (far > w.far) { w.far = far; w.at.copy(_v); }
        }
      }
    }
    o.children.forEach(look);
  };
  look(group);
  return [...new Map(ways.filter((w) => w.far > -Infinity).map((w) => [w.at.toArray().join(), w.at])).values()];
}

/** The lowest of some points once moved by a matrix: its height. where: set to the point. */
function lowest(points, matrix, where = null) {
  const e = matrix.elements;
  let low = Infinity, at = null;
  for (const p of points) {
    const y = e[1] * p.x + e[5] * p.y + e[9] * p.z + e[13];
    if (y < low) { low = y; at = p; }
  }
  if (where && at) where.copy(at).applyMatrix4(matrix);
  return low;
}

export class GroundTouch {
  /** model: the Pod Factory model. */
  constructor(model) {
    this.model = model;
    this.brakes = model.engines.map((e) => e.airBrakes.map((hinge) => ({ hinge, points: outermost(hinge) })));
    this.parts = [
      ...model.engines.map((e) => ({ group: e.group, points: outermost(e.group, e.airBrakes) })),
      { group: model.cockpit, points: outermost(model.cockpit, model.dropTanks) },
    ];
    /** How far the engines reach out from their middle line, on average round them: pipes, tanks and fins as well as the body. */
    this.engineReach = this.parts.slice(0, 2).reduce((sum, { points }) => sum + points.reduce((s, p) => s + Math.hypot(p.y, p.z), 0) / points.length, 0) / 2;
    /** Left engine, right engine, cockpit: how far it was pushed into the ground (0: not touching), and where it touches. */
    this.touch = this.parts.map(() => ({ depth: 0, at: new THREE.Vector3() }));
  }

  /** Nothing is touching: the pod is on a ramp, which its model already follows, or in pieces. */
  none() { for (const t of this.touch) t.depth = 0; }

  /** Lifts whatever has been put through the ground. Once the parts are placed, before the cables are strung between them. */
  settle() {
    const { root, body } = this.model;
    root.updateMatrix();
    body.updateMatrix();
    _pod.multiplyMatrices(root.matrix, body.matrix);
    this.parts.forEach(({ group, points }, i) => {
      const touch = this.touch[i];
      group.updateMatrix();
      const low = lowest(points, _m.multiplyMatrices(_pod, group.matrix), touch.at);
      touch.depth = Math.max(0, -low);
      if (!touch.depth) return;
      // The first bit goes in, then less and less, so it settles onto the ground rather than stopping dead at it.
      const lift = touch.depth - DIG * (1 - Math.exp(-touch.depth / DIG));
      group.position.y += lift / _pod.elements[5];
      touch.at.y += lift;
    });
  }

  /** An open air brake of one engine that reaches the ground is pushed back as far as it has to be. Once they are swung open. */
  foldBrakes(i) {
    const { root, body } = this.model, { group } = this.parts[i];
    group.updateMatrix();
    _pod.multiplyMatrices(root.matrix, body.matrix).multiply(group.matrix);
    for (const { hinge, points } of this.brakes[i]) {
      const open = hinge.rotation.z;
      if (Math.abs(open) < 0.05) continue;
      const height = (angle) => {
        hinge.rotation.z = angle;
        hinge.updateMatrix();
        hinge.parent.updateMatrix();
        return lowest(points, _m.multiplyMatrices(_pod, hinge.parent.matrix).multiply(hinge.matrix));
      };
      const out = height(open);
      if (out >= -DIG) continue;
      const shut = height(0);
      hinge.rotation.z = open * Math.max(0, Math.min(1, (shut + DIG) / Math.max(0.01, shut - out)));
    }
  }
}
