/**
 * Something hard dragging along the ground: sparks, dirt and clods, a tail of dust, and a scar left behind (scars.js).
 *
 * Not only for pods: give anything that can drag a Scrape of its own, call drag() every frame it is on the ground and end()
 * when it isn't. It works on any track, in its colours, and in replays. Looks only.
 */
import { particles, COLORS } from './effects.js';
import { grit } from './grit.js';
import { Scratcher } from './scars.js';
import { clamp, randRange } from '../shared/utils.js';

const SPARKS = 110, PUFFS = 60, CLODS = 18;    // a second, for the hardest scrape at FAST
const FAST = 60;                              // units/s
const REST = 0.4;                             // seconds off the ground before touching it again counts as a fresh hit

export class Scrape {
  constructor() {
    this.scar = new Scratcher();
    this.since = Infinity;                      // seconds since it was last on the ground
    this.puffs = 0;
  }

  /** Was it on the ground when last heard of? */
  get on() { return this.since === 0; }

  /**
   * On the ground this frame.
   * x, z: where the scar runs. atX, atZ: where it touches, if that is somewhere else (the sparks fly from there).
   * vx, vz: how it is moving. hard: 0 to 1. width: of the scar, in units.
   */
  drag(dt, { x, z, atX = x, atZ = z, vx, vz, hard, width }) {
    if (dt <= 0) return;
    this.scar.mark(x, z, 0.5 + 0.5 * hard, width);
    const speed = Math.hypot(vx, vz), much = hard * clamp(speed / FAST, 0.1, 1.4);
    if (this.since > REST) {                    // the first touch
      grit.thump(atX, atZ, vx, vz, 14 * much);
      grit.clods(atX, atZ, vx, vz, 4 * much);
      this.puffs += 4 * much;
    }
    this.since = 0;
    grit.scrape(atX, atZ, vx, vz, dt * SPARKS * much);
    grit.clods(atX, atZ, vx, vz, dt * CLODS * much);
    this.puffs += dt * PUFFS * much;
    for (; this.puffs >= 1; this.puffs--) {
      const back = Math.random() * dt;          // spread over the ground covered since the last frame
      particles.spawn(atX - vx * back + randRange(-0.4, 0.4), 0.4, atZ - vz * back + randRange(-0.4, 0.4), vx * 0.3 + randRange(-3, 3), randRange(1, 4.5), vz * 0.3 + randRange(-3, 3),
        { size: randRange(0.9, 1.9), grow: 6, life: randRange(0.6, 1.5), color: COLORS.dust, alpha: 0.5 });
    }
  }

  /** Off the ground (or gone). Call it every frame it isn't dragging: the scar ends, and time passes. */
  end(dt = 0) {
    this.scar.lift();
    this.since += dt;
  }
}
