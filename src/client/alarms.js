/**
 * Cockpit alarms: a sound of its own for each thing going wrong with your pod, so you can hear
 * what's wrong without looking down at the HUD. All synthesised (no sound files), like audio.js,
 * and only for your own pod, never one you're watching.
 *
 * One-shots, played the moment it happens:
 *   flameout       a falling "power down" sweep, from that engine's side; a short rising chirp when it relights
 *   stall          two sharp high chirps, from that engine's side (compressor stall, aero.js)
 *   damage         a low grinding buzz when a part drops to worn (amber) or bad (red)
 *   gate           a flat buzzer for a missed gate
 * Repeating, while it lasts. Only the most urgent one sounds, so they never pile up:
 *   overheat       fast pips that speed up as the heat climbs from the red line towards a flameout
 *   critical       a two-tone klaxon while a part is about to give out
 *   wrongWay       two low horn blasts
 *   short          one low bell: not enough fuel left to finish
 *   lowFuel        a falling two-note chime under 15% fuel
 *
 * L cycles the alarm volume (off / quiet / normal / loud), saved in this browser; N mutes them with
 * everything else.
 */
import { audio } from './audio.js';
import { storage } from './storage.js';

export const ALARM_VOLUMES = [
  { name: 'Off', gain: 0 },
  { name: 'Quiet', gain: 0.5 },
  { name: 'Normal', gain: 1 },
  { name: 'Loud', gain: 1.6 },
];
const VOLUME_KEY = 'pod-proto.alarm-volume';
const DEFAULT_VOLUME = 2;
const BASE_GAIN = 0.16;           // overall alarm level under the engine and music (Normal)

// Repeating alarms, most urgent first, and how often each repeats (seconds).
const REPEATING = ['overheat', 'critical', 'wrongWay', 'short', 'lowFuel'];
const REPEAT = { critical: 1.6, wrongWay: 1.4, short: 6, lowFuel: 4 };
// Damage steps that sound the grinding buzz as a part's integrity drops through them (hud.js colours).
const DAMAGE_STEPS = [0.75, 0.35];

let volume = DEFAULT_VOLUME;
try {
  const saved = ALARM_VOLUMES.findIndex((v) => v.name === storage.getItem(VOLUME_KEY));
  if (saved >= 0) volume = saved;
} catch { /* storage blocked: use the default */ }

let bus = null;                   // gain node all alarms go through
let current = null;               // the repeating alarm sounding now
let nextAt = 0;                   // when it sounds again (audio clock)
let watched = null;               // the pod the edge detection below remembers
const was = { flameoutL: false, flameoutR: false, damage: {} };

function ready() {
  if (!audio.ctx || audio.muted || ALARM_VOLUMES[volume].gain === 0) return null;
  if (!bus) {
    bus = audio.ctx.createGain();
    bus.connect(audio.ctx.destination);
  }
  bus.gain.value = BASE_GAIN * ALARM_VOLUMES[volume].gain;
  return audio.ctx;
}

/** Where an engine's sound comes from: left engine to the left, right to the right. */
const sideOf = (engineKey) => (engineKey === 'engineL' ? -0.7 : engineKey === 'engineR' ? 0.7 : 0);

/**
 * One tone: an oscillator from start to start + length with a quick attack and a decay.
 * freq may be [from, to] for a sweep. pan -1 (left) .. 1 (right).
 */
function tone(ctx, { type = 'square', freq, start, length, level = 1, pan = 0, attack = 0.005, lowpass = 0 }) {
  const osc = ctx.createOscillator();
  osc.type = type;
  const [f0, f1] = Array.isArray(freq) ? freq : [freq, freq];
  osc.frequency.setValueAtTime(f0, start);
  if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(f1, start + length);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(level, start + attack);
  gain.gain.setValueAtTime(level, start + Math.max(attack, length * 0.6));
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  let node = osc.connect(gain);
  if (lowpass) {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = lowpass;
    node = node.connect(lp);
  }
  if (pan && ctx.createStereoPanner) {
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    node = node.connect(p);
  }
  node.connect(bus);
  osc.start(start);
  osc.stop(start + length + 0.02);
}

/** A bell: a sine with a quieter overtone and a long ring. */
function bell(ctx, freq, start, level = 1) {
  tone(ctx, { type: 'sine', freq, start, length: 0.9, level: 0.9 * level, attack: 0.004 });
  tone(ctx, { type: 'sine', freq: freq * 2.76, start, length: 0.35, level: 0.25 * level, attack: 0.004 });
}

// Each alarm's sound, starting at audio clock time t.
const SOUNDS = {
  flameout(ctx, t, pan) {
    tone(ctx, { type: 'sawtooth', freq: [900, 140], start: t, length: 0.75, level: 0.8, pan, lowpass: 2200 });
    tone(ctx, { type: 'sawtooth', freq: [905, 141], start: t, length: 0.75, level: 0.5, pan, lowpass: 2200 });
  },
  relight(ctx, t, pan) {
    tone(ctx, { type: 'triangle', freq: [420, 900], start: t, length: 0.16, level: 0.6, pan });
  },
  stall(ctx, t, pan) {
    tone(ctx, { type: 'square', freq: 1900, start: t, length: 0.05, level: 0.55, pan });
    tone(ctx, { type: 'square', freq: 1900, start: t + 0.09, length: 0.05, level: 0.55, pan });
  },
  damage(ctx, t) {
    tone(ctx, { type: 'square', freq: 92, start: t, length: 0.4, level: 0.9, lowpass: 900, attack: 0.01 });
    tone(ctx, { type: 'sawtooth', freq: 97, start: t, length: 0.4, level: 0.7, lowpass: 900, attack: 0.01 });
  },
  gate(ctx, t) {
    tone(ctx, { type: 'square', freq: 150, start: t, length: 0.5, level: 0.7, lowpass: 1400 });
    tone(ctx, { type: 'square', freq: 157, start: t, length: 0.5, level: 0.7, lowpass: 1400 });
  },
  overheat(ctx, t, pan) {
    tone(ctx, { type: 'square', freq: 1250, start: t, length: 0.06, level: 0.45, pan, lowpass: 4000 });
  },
  critical(ctx, t) {
    for (let i = 0; i < 4; i++) {
      tone(ctx, { type: 'sawtooth', freq: i % 2 ? 415 : 554, start: t + i * 0.19, length: 0.18, level: 0.6, lowpass: 2500, attack: 0.01 });
    }
  },
  wrongWay(ctx, t) {
    for (let i = 0; i < 2; i++) {
      tone(ctx, { type: 'square', freq: 196, start: t + i * 0.24, length: 0.17, level: 0.7, lowpass: 1100, attack: 0.01 });
      tone(ctx, { type: 'square', freq: 247, start: t + i * 0.24, length: 0.17, level: 0.4, lowpass: 1100, attack: 0.01 });
    }
  },
  short(ctx, t) {
    bell(ctx, 392, t, 0.8);
  },
  lowFuel(ctx, t) {
    bell(ctx, 988, t);
    bell(ctx, 659, t + 0.28);
  },
};

function play(name, pan = 0) {
  const ctx = ready();
  if (!ctx) return;
  SOUNDS[name](ctx, ctx.currentTime + 0.01, pan);
}

/** How long until the overheat pips repeat: from 0.4 s at the red line down to 0.1 s at a flameout. */
const overheatGap = (heat, from) => 0.4 - 0.3 * Math.min(1, Math.max(0, (heat - from) / Math.max(0.02, 1 - from)));

export const alarms = {
  /** A compressor stall on your pod (the 'stall' event). */
  stall(engineKey) { play('stall', sideOf(engineKey)); },
  /** You missed a gate (the 'gate' event). */
  gate() { play('gate'); },

  /** Steps to the next alarm volume (wrapping round), saves it and returns "Alarms: Normal" etc. */
  cycleVolume() {
    volume = (volume + 1) % ALARM_VOLUMES.length;
    try { storage.setItem(VOLUME_KEY, ALARM_VOLUMES[volume].name); } catch { /* not saved, still applied */ }
    if (ALARM_VOLUMES[volume].gain > 0) play('lowFuel');   // a sample at the new level
    return this.label();
  },
  /** Settings page: the volume step in use (index into ALARM_VOLUMES), and picking one. */
  volumeIndex() { return volume; },
  setVolume(index) {
    volume = (Number(index) - 1 + ALARM_VOLUMES.length) % ALARM_VOLUMES.length;
    return this.cycleVolume();
  },
  /** Ran dry: both engines wind down at once. */
  powerDown() { play('flameout', sideOf('engineL')); play('flameout', sideOf('engineR')); },
  label() { return `Alarms: ${ALARM_VOLUMES[volume].name.toLowerCase()}`; },

  /**
   * Once a frame. pod: your own pod (null when watching). warnings: hud.js's warning state for it,
   * or null when nothing should sound (not racing, paused, results...).
   */
  update(pod, warnings) {
    if (pod !== watched) {
      watched = pod;
      was.flameoutL = was.flameoutR = false;
      was.damage = {};
      current = null;
    }
    if (!pod || !warnings) { current = null; return; }
    const { engineL, engineR, cockpit } = pod.components;

    // Engines going out and lighting again.
    for (const [key, engine, flag] of [['engineL', engineL, 'flameoutL'], ['engineR', engineR, 'flameoutR']]) {
      const out = engine.flameout > 0 || pod.fuel <= 0;     // out of fuel, it never relights
      if (out && !was[flag] && pod.fuel > 0) play('flameout', sideOf(key));
      else if (!out && was[flag]) play('relight', sideOf(key));
      was[flag] = out;
    }
    // A part dropping through a damage step. Repairs (pit crew, respawn) just reset the memory.
    for (const [key, part] of [['engineL', engineL], ['cockpit', cockpit], ['engineR', engineR]]) {
      const step = DAMAGE_STEPS.filter((s) => part.integrity < s).length;
      if (was.damage[key] != null && step > was.damage[key] && part.integrity > 0) play('damage', sideOf(key));
      was.damage[key] = step;
    }

    // The most urgent repeating alarm. A new one sounds straight away; the same one keeps its rhythm.
    const name = REPEATING.find((n) => warnings[n]) ?? null;
    if (!name) { current = null; return; }
    const ctx = ready();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (name !== current) { current = name; nextAt = now; }
    if (now < nextAt) return;
    let pan = 0;
    if (name === 'overheat') pan = Math.max(-0.5, Math.min(0.5, (engineR.heat - engineL.heat) * 5));
    SOUNDS[name](ctx, now + 0.01, pan);
    nextAt = now + (name === 'overheat' ? overheatGap(warnings.heat, warnings.overheatFrom) : REPEAT[name]);
  },
};
