/**
 * An engine running out of fuel, as seen and heard. On the last few percent of the tank the engines cut out for a
 * moment and catch again with a bang, more often the closer it is to empty. When it is empty they
 * die at different moments, each with a few last coughs. Each goes by its own tank, so the emptier side starts first.
 *
 * Looks and sound only: it reads the pod and never changes it. The simulation's engines pull as normal until
 * the last drop, so nobody loses speed or a place to it.
 */
import { tankLevel } from '../shared/fuelTanks.js';
import { clamp, damp, randRange } from '../shared/utils.js';

const NEARLY_OUT = 0.03;         // share of its tank where the coughing starts: about 7 s at full dry, 1 s on the afterburner
const GAP = { first: 2, last: 0.3 };          // seconds between an engine's coughs, as they start and on the last drops
const LAST_COUGHS = [2, 4];      // each engine catches this many times after the tank is empty
const SMOKE_FADE = 0.35;         // how fast the smoke off a dead engine thins out (share a second)

const newEngine = () => ({ cut: 0, surge: 0, out: 0, next: randRange(0.1, GAP.first), coughs: 0, smoke: 0 });

export class Splutter {
  constructor() { this.reset(); }

  /**
   * Per engine, left then right. cut: how much of its power is missing, 0 to 1. surge: the lurch as it catches again, 1 fading
   * to 0. smoke: how much it is smoking, 0 to 1.
   */
  reset() {
    this.engines = [newEngine(), newEngine()];
    this.dying = false;
  }

  /** Runs once per rendered frame. onCatch(engine 0 or 1, strength 0 to 1) is called as an engine catches with a bang. */
  update(pod, dt, onCatch) {
    if (dt <= 0) return;
    const dry = pod.state === 'dead' && pod.fuel <= 0;
    if (dry && !this.dying) for (const e of this.engines) Object.assign(e, { coughs: Math.round(randRange(...LAST_COUGHS)), out: 0, next: randRange(0.1, 0.45), smoke: 1 });
    this.dying = dry;
    this.engines.forEach((e, i) => {
      const starved = pod.state === 'racing' && !pod.pit ? clamp(1 - tankLevel(pod, i ? 'engineR' : 'engineL') / NEARLY_OUT, 0, 1) : 0;
      e.surge = damp(e.surge, 0, dry ? 9 : 6, dt);
      if (dry) {
        // Out, but for a flash each time it nearly catches. The gaps get longer and the bangs weaker.
        e.cut = 1;
        e.next -= dt;
        if (e.coughs > 0 && e.next <= 0) {
          e.surge = 0.4 + 0.15 * e.coughs;
          onCatch(i, e.surge);
          e.coughs--;
          e.next = randRange(0.15, 0.3) + 0.35 / (e.coughs + 1);
        }
        e.smoke = damp(e.smoke, 0, SMOKE_FADE, dt);
        return;
      }
      if (e.out > 0) {
        e.out -= dt;
        if (e.out <= 0) { e.surge = randRange(0.5, 1); onCatch(i, 0.3 + 0.5 * starved * e.surge); }
      } else if (starved > 0) {
        e.next -= dt;
        if (e.next <= 0) {
          e.out = randRange(0.06, 0.14) + 0.12 * starved * Math.random();
          e.next = randRange(0.5, 1.5) * (GAP.first + (GAP.last - GAP.first) * starved);
        }
      }
      e.cut = damp(e.cut, e.out > 0 ? 1 : 0, 40, dt);
      e.smoke = damp(e.smoke, e.out > 0 ? 1 : 0.35 * starved, e.out > 0 ? 20 : 3, dt);
    });
  }

  /** What is left of both engines' sound, 0 to 1. */
  get voice() { return 1 - (this.engines[0].cut + this.engines[1].cut) / 2; }
}
