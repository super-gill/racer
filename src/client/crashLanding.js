/**
 * How a pod with its engines off comes down: it sinks as it loses speed, one corner after another, hits the ground,
 * skips and skids to a stop. Which corner goes first and how it bounces are different every time.
 *
 * Looks only. The simulation decides when it touches down, how far it slides and which way it slews
 * (Pod.touchDown and stepDeadPod); this draws the heights of its three pieces to match.
 */
import { clamp, randRange } from '../shared/utils.js';

const GRAVITY = 26;
const BOUNCE = 0.3;              // share of the falling speed a piece bounces back with
const MAX_KICK = 8;            // units/s: the hardest skip off the ground
const SKIPS = 0.07;              // skips a second for each unit/s of speed
const DROP_SHAPE = 2;            // it holds its height at first, then falls away faster and faster
const GENTLE = 6;                // units/s: slower than this it is just set down, as after a sprint

export class CrashLanding {
  /** rest: height of each piece when it lies on the ground: left engine, right engine, cockpit. */
  constructor(rest) {
    this.rest = rest;
    this.reset();
  }

  reset() { this.pieces = null; }

  /** heights: where the pieces are as the engines die. */
  begin(pod, heights) {
    this.from = pod.speed;
    // Each piece reaches the ground at its own point of the way down: the first as the pod touches, the others just after.
    const order = [0, 1, 2].sort(() => Math.random() - 0.5);
    this.pieces = heights.map((y, i) => ({ start: y, y, v: 0, down: false, late: 1 + 0.06 * order.indexOf(i) }));
  }

  /**
   * Runs once per rendered frame for a pod whose engines are off, and moves heights to where the pieces are.
   * lift: how much each piece is held up by an engine that nearly catches. onHit(piece, strength 0 to 1) is called
   * each time one hits the ground.
   */
  update(pod, dt, heights, lift, onHit) {
    if (!this.pieces) this.begin(pod, heights);
    if (pod.coasting) this.touch = pod.touchSpeed;
    const touch = Math.min(this.touch ?? pod.speed, this.from - 0.01);
    // 0 as the engines die, 1 at touchdown. One that dies standing still has no way to go: it drops at once.
    const way = this.from - touch < 0.5 && !pod.coasting ? 2 : (this.from - pod.speed) / Math.max(0.01, this.from - touch);
    this.pieces.forEach((p, i) => {
      const rest = this.rest[i];
      if (!p.down) {
        const want = rest + (p.start - rest) * (1 - clamp(way / p.late, 0, 1) ** DROP_SHAPE) + lift[i];
        // Never faster than it would fall, so one that dies nearly stopped still comes down rather than jumping there.
        p.v = clamp((want - p.y) / Math.max(dt, 1e-4), p.v - GRAVITY * dt, 4);
        p.y += p.v * dt;
        if (!pod.coasting && p.y <= rest + 0.02) this.hit(pod, p, i, rest, onHit);
      } else {
        p.v -= GRAVITY * dt;
        p.y += p.v * dt;
        if (p.y <= rest) {
          p.y = rest;
          if (p.v < -1.5) { onHit(i, clamp(-p.v / 10, 0, 1)); p.v *= -BOUNCE; } else p.v = 0;
          if (pod.speed > GENTLE && Math.random() < pod.speed * SKIPS * dt) p.v = this.kick(pod);
        }
      }
      heights[i] = p.y;
    });
  }

  hit(pod, p, i, rest, onHit) {
    p.down = true;
    p.y = rest;
    p.v = pod.speed > GENTLE ? this.kick(pod) : 0;
    onHit(i, clamp(pod.speed / 40, 0.1, 1));
  }

  kick(pod) { return randRange(0.35, 1) * Math.min(MAX_KICK, pod.speed * 0.25); }

  /** Is this piece dragging along the ground? */
  dragging(i) { const p = this.pieces?.[i]; return !!p && p.down && p.y < this.rest[i] + 0.15; }
}
