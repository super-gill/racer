/**
 * A race on tape: every pod's state many times a second, and what happened in between, so that it can be
 * watched again afterwards (client/replay.js). It keeps what a LAN snapshot would send (netState.js), packed into
 * plain numbers: about 3.5 MB a minute for six pods.
 *
 * A tape is what was seen, not the inputs that made it, so it plays the same after a tuning change, at any
 * speed and from any point.
 */
import { packPod, unpackPod, blendPod, packRace, unpackRace, packEvent, unpackEvent } from './netState.js';
import { FIXED_DT } from './config.js';
import { clamp } from './utils.js';

const STEPS_PER_ROW = 4;                       // simulation steps from one row to the next: 30 rows a second
export const ROW_DT = STEPS_PER_ROW * FIXED_DT;
const CHUNK_ROWS = 300;                        // storage grows by this many rows at a time
const LONGEST = 20 * 60;                       // seconds: a tape stops there, before it takes too much memory
const RACE_FIELDS = 3;                         // packRace's

/** Texts are kept in a list and stood in for by a number far below any real value. */
const WORD = -1e9, WORD_STEP = 1024;

export class ReplayTape {
  constructor() { this.clear(); }

  clear() {
    this.chunks = [];
    this.rows = 0;
    this.steps = 0;
    this.width = 0;                            // numbers in a row
    this.podFields = 0;
    this.words = [];
    this.events = [];                          // { row, e (packed) }: it happened just before that row was written
  }

  /** Seconds from the first row to the last. */
  get length() { return Math.max(0, this.rows - 1) * ROW_DT; }
  get full() { return this.length >= LONGEST; }

  /** After each simulation step. events: what that step emitted. */
  record(race, pods, events) {
    if (this.full) return;
    for (const e of events) this.events.push({ row: this.rows, e: packEvent(e) });
    if (this.steps++ % STEPS_PER_ROW) return;
    const packed = pods.map(packPod);
    if (!this.width) {
      this.podFields = packed[0].length;
      this.width = RACE_FIELDS + pods.length * this.podFields;
    }
    const at = this.rows % CHUNK_ROWS;
    if (at === 0) this.chunks.push(new Float32Array(CHUNK_ROWS * this.width));
    this.chunks[this.chunks.length - 1].set([...packRace(race), ...packed.flat()].map((v) => this.toNumber(v)), at * this.width);
    this.rows++;
  }

  toNumber(v) {
    if (typeof v === 'number') return v;
    if (v == null) return NaN;
    let i = this.words.indexOf(v);
    if (i < 0) i = this.words.push(v) - 1;
    return WORD - i * WORD_STEP;
  }

  fromNumber(n) {
    if (Number.isNaN(n)) return null;
    return n <= WORD / 2 ? this.words[Math.round((WORD - n) / WORD_STEP)] : n;
  }

  /** Part of a row: from is the first number wanted, count how many. */
  read(row, from, count) {
    const start = (row % CHUNK_ROWS) * this.width + from;
    return Array.from(this.chunks[Math.floor(row / CHUNK_ROWS)].subarray(start, start + count), (n) => this.fromNumber(n));
  }

  /** The row that is next at a time on the tape: what it shows is on the way there from the row before. */
  rowAt(time) { return Math.min(this.rows - 1, Math.max(0, Math.ceil(time / ROW_DT - 1e-6))); }

  /** Puts a race and its pods (in the order they were recorded) as they were at a time on the tape, in seconds. */
  show(time, race, pods) {
    const next = this.rowAt(time), before = Math.max(0, next - 1);
    const k = next === before ? 1 : Math.min(1, Math.max(0, time / ROW_DT - before));
    const raceRow = this.read(next, 0, RACE_FIELDS), raceBefore = this.read(before, 0, RACE_FIELDS);
    unpackRace(race, raceRow);
    race.time = raceBefore[2] + (raceRow[2] - raceBefore[2]) * k;
    pods.forEach((pod, i) => {
      const from = RACE_FIELDS + i * this.podFields;
      const b = this.read(next, from, this.podFields);
      unpackPod(pod, b);
      if (k < 1) blendPod(pod, this.read(before, from, this.podFields), b, k);
    });
  }

  /** One pod (by its place in the recorded order) as it was on a row, put into `pod`, any spare one. */
  showPod(row, i, pod) {
    unpackPod(pod, this.read(clamp(row, 0, this.rows - 1), RACE_FIELDS + i * this.podFields, this.podFields));
  }

  /** What happened after one row and up to another, in order, with the pods from podsById (id to pod). */
  eventsBetween(after, upTo, podsById) {
    // The first event past the row, by halving: a long race has thousands.
    let lo = 0, hi = this.events.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (this.events[mid].row <= after) lo = mid + 1; else hi = mid; }
    const out = [];
    for (; lo < this.events.length && this.events[lo].row <= upTo; lo++) {
      const e = unpackEvent(this.events[lo].e, podsById);
      if (e) out.push(e);
    }
    return out;
  }

  /** The last wreck of a pod up to a row, or null. */
  lastCrash(podId, upTo) {
    for (let i = this.events.length - 1; i >= 0; i--) {
      const { row, e } = this.events[i];
      if (row <= upTo && e.type === 'crash' && e.pod?.podId === podId) return e;
    }
    return null;
  }
}
