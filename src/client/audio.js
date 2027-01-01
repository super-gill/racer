/**
 * Audio. A synthesised engine drone, turbine whine, afterburner roar, gravel hiss on the rough, impact thumps, and the
 * wind and the crash of glass when the cockpit's window goes.
 * No sound files. Browsers only allow audio after a key press, so it starts on the first key.
 */

export const audio = {
  ctx: null,
  muted: false,
  openAir: false,                // in a cockpit whose window has broken out (dashboard.js)
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AudioCtx = window.AudioContext || /** @type {any} */ (window).webkitAudioContext;
    if (!AudioCtx) return;
    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = 0;
      this.master.connect(ctx.destination);
      this.filter = ctx.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.value = 500;
      this.filter.connect(this.master);
      this.oscA = ctx.createOscillator();
      this.oscA.type = 'sawtooth';
      this.oscB = ctx.createOscillator();
      this.oscB.type = 'square';
      const bGain = ctx.createGain();
      bGain.gain.value = 0.35;
      this.oscA.connect(this.filter);
      this.oscB.connect(bGain).connect(this.filter);
      this.oscA.start();
      this.oscB.start();
      // Turbine whine rises with revs.
      this.whine = ctx.createOscillator();
      this.whine.type = 'sine';
      this.whineGain = ctx.createGain();
      this.whineGain.gain.value = 0;
      this.whine.connect(this.whineGain).connect(ctx.destination);
      this.whine.start();
      // Afterburner roar: looped noise through a low band-pass.
      const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const roar = ctx.createBufferSource();
      roar.buffer = noise;
      roar.loop = true;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 260;
      band.Q.value = 0.7;
      this.roarGain = ctx.createGain();
      this.roarGain.gain.value = 0;
      roar.connect(band).connect(this.roarGain).connect(ctx.destination);
      roar.start();
      // Gravel hiss on the rough: the same noise, high-passed, louder the faster you go.
      const grit = ctx.createBufferSource();
      grit.buffer = noise;
      grit.loop = true;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 1800;
      this.gravelGain = ctx.createGain();
      this.gravelGain.gain.value = 0;
      grit.connect(hp).connect(this.gravelGain).connect(ctx.destination);
      grit.start(0, 0.7);
      // Wind in your face, once the cockpit's window is out: the same noise, low and gusting.
      const air = ctx.createBufferSource();
      air.buffer = noise;
      air.loop = true;
      this.windTone = ctx.createBiquadFilter();
      this.windTone.type = 'bandpass';
      this.windTone.Q.value = 0.7;
      this.windGain = ctx.createGain();
      this.windGain.gain.value = 0;
      air.connect(this.windTone).connect(this.windGain).connect(ctx.destination);
      air.start(0, 1.3);
    } catch {
      this.ctx = null;
    }
  },
  /**
   * pod: the pod being listened to. silentWanted: true when paused, on the title screen, etc.
   * voice: how much of its engines is heard, less as they splutter on the last of the fuel (splutter.js).
   */
  update(pod, silentWanted, voice = 1) {
    if (!this.ctx || !pod) return;
    const t = this.ctx.currentTime;
    const { engineL, engineR } = pod.components;
    const thrust = (Math.abs(engineL.thrust) + Math.abs(engineR.thrust)) / 2;
    const afterburner = (engineL.afterburner + engineR.afterburner) / 2;
    const boosting = afterburner > 0.3;
    const spool = (engineL.spool + engineR.spool) / 2;
    const pitch = 45 + pod.speed * 0.9 + thrust * 18;
    this.oscA.frequency.setTargetAtTime(pitch, t, 0.08);
    this.oscB.frequency.setTargetAtTime(pitch * 1.503, t, 0.08);
    this.filter.frequency.setTargetAtTime(280 + thrust * 900 + (boosting ? 1400 : 0) + pod.speed * 6, t, 0.1);
    const off = this.muted || silentWanted, silent = off || pod.state !== 'racing';
    const quick = voice < 0.95 ? 0.02 : 0.1;       // a splutter cuts in and out faster than the engines spool
    this.master.gain.setTargetAtTime(silent ? 0 : (0.03 + thrust * 0.045) * voice, t, quick);
    this.whine.frequency.setTargetAtTime(300 + spool * 1500, t, 0.05);
    // The turbines are heard winding down after the engines have died.
    this.whineGain.gain.setTargetAtTime(off || pod.state === 'crashed' ? 0 : 0.012 * spool, t, 0.1);
    this.roarGain.gain.setTargetAtTime(silent ? 0 : 0.12 * afterburner * voice, t, quick);
    // The same hiss for a pod with its engines off: rushing air as it glides, then the ground tearing past under it.
    const hiss = pod.state === 'racing' ? 0.07 * (pod.rough ?? 0) * Math.min(1, pod.speed / 50)
      : pod.coasting ? 0.02 * Math.min(1, pod.speed / 80) : pod.state === 'dead' ? 0.11 * Math.min(1, pod.speed / 25) : 0;
    this.gravelGain.gain.setTargetAtTime(off ? 0 : hiss, t, 0.06);
    const rush = this.openAir ? Math.min(1, pod.speed / 120) : 0, gust = 1 + 0.25 * Math.sin(t * 2.1) + 0.15 * Math.sin(t * 5.3);
    this.windTone.frequency.setTargetAtTime(300 + 700 * rush * gust, t, 0.1);
    this.windGain.gain.setTargetAtTime(off ? 0 : 0.16 * rush * gust, t, 0.1);
  },
  /**
   * An engine run up and shut down on the bench, about three seconds. spool and thrust: build multipliers, which set how
   * fast it climbs and how deep it roars. state: how its air suits it (engineBuild.js): starved it gasps at full revs,
   * surging it coughs on the way down.
   */
  /** The page is out of sight, or back: everything here stops, and carries on. */
  hush(away) { if (away) this.ctx?.suspend(); else this.ctx?.resume(); },
  /** Two notes on a bell: somebody has written. */
  mail() {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    for (const [freq, at] of [[880, 0], [1320, 0.16]]) for (const [part, level] of [[1, 0.13], [2.76, 0.03]]) {
      const t = ctx.currentTime + 0.05 + at, osc = ctx.createOscillator(), out = ctx.createGain();
      osc.frequency.value = freq * part;
      out.gain.setValueAtTime(0.0001, t);
      out.gain.exponentialRampToValueAtTime(level, t + 0.01);
      out.gain.exponentialRampToValueAtTime(0.0001, t + 1.1 / part);
      osc.connect(out).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 1.2);
    }
  },
  testFire({ spool, thrust, state }) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime, up = 1.1 / spool, top = t + up, down = t + 2.3, end = t + 3.4;
    const out = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.connect(out).connect(ctx.destination);
    lp.frequency.setValueAtTime(250, t);
    lp.frequency.exponentialRampToValueAtTime(1700 * thrust, top);
    lp.frequency.setValueAtTime(1700 * thrust, down);
    lp.frequency.exponentialRampToValueAtTime(200, end);
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(0.09, top);
    if (state === 'starved') for (let k = 0; top + k * 0.16 < down; k++) out.gain.linearRampToValueAtTime(k % 2 ? 0.085 : 0.03, top + k * 0.16);
    out.gain.setValueAtTime(0.085, down);
    out.gain.exponentialRampToValueAtTime(0.0001, end);
    for (const [type, low, high] of /** @type {[OscillatorType, number, number][]} */ ([['sawtooth', 40, 120 / thrust], ['square', 61, 181 / thrust], ['sine', 300, 1700]])) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(low, t);
      osc.frequency.exponentialRampToValueAtTime(high, top);
      osc.frequency.setValueAtTime(high, down);
      osc.frequency.exponentialRampToValueAtTime(low, end);
      osc.connect(lp);
      osc.start(t);
      osc.stop(end);
    }
    if (state === 'surging') for (const at of [2350, 2650, 2850]) setTimeout(() => this.bang(0.5), at);
  },
  /** The cockpit's window breaking out: a crash of glass, then a few bits ringing. */
  shatter() {
    if (!this.ctx || this.muted) return;
    this.bang(0.7, 0.5, 7000);
    const ctx = this.ctx, t = ctx.currentTime;
    for (let i = 0; i < 12; i++) {
      const osc = ctx.createOscillator(), gain = ctx.createGain(), at = t + 0.02 + 0.5 * Math.random();
      osc.type = 'triangle';
      osc.frequency.value = 2200 + 4500 * Math.random();
      gain.gain.setValueAtTime(0, t);
      gain.gain.setValueAtTime(0.03, at);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.12);
      osc.connect(gain).connect(ctx.destination);
      osc.start(at);
      osc.stop(at + 0.13);
    }
  },
  /** A crowd: a roar that settles into a murmur, with whistles in it. Returns what stops it. */
  cheer(strength) {
    if (!this.ctx || this.muted) return () => {};
    const ctx = this.ctx, t = ctx.currentTime, seconds = 3;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate), data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(), out = ctx.createGain();
    src.buffer = buffer;
    src.loop = true;
    // Voices sit in a few bands, each swelling in its own time.
    for (const [tone, level, swell] of [[480, 0.5, 0.31], [950, 0.35, 0.47], [1900, 0.12, 0.73]]) {
      const band = ctx.createBiquadFilter(), gain = ctx.createGain(), wave = ctx.createOscillator(), depth = ctx.createGain();
      band.type = 'bandpass';
      band.frequency.value = tone;
      band.Q.value = 1.1;
      gain.gain.value = level;
      wave.frequency.value = swell;
      depth.gain.value = level * 0.35;
      wave.connect(depth).connect(gain.gain);
      src.connect(band).connect(gain).connect(out);
      wave.start();
      src.addEventListener('ended', () => wave.stop());
    }
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(0.42 * strength, t + 0.7);
    out.gain.setTargetAtTime(0.13 * strength, t + 3.5, 2.5);
    out.connect(ctx.destination);
    src.start();
    for (let i = 0; i < 5; i++) {
      const osc = ctx.createOscillator(), gain = ctx.createGain(), at = t + 0.5 + 4 * Math.random(), pitch = 1900 + 900 * Math.random();
      osc.frequency.setValueAtTime(pitch, at);
      osc.frequency.linearRampToValueAtTime(pitch * 1.35, at + 0.25);
      osc.frequency.linearRampToValueAtTime(pitch * 0.9, at + 0.5);
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(0.012 * strength, at + 0.06);
      gain.gain.linearRampToValueAtTime(0, at + 0.5);
      osc.connect(gain).connect(out);
      osc.start(at);
      osc.stop(at + 0.55);
    }
    return () => {
      const now = ctx.currentTime;
      out.gain.cancelScheduledValues(now);
      out.gain.setTargetAtTime(0, now, 0.15);
      src.stop(now + 1);
    };
  },
  /** seconds and tone (Hz): shorter and lower for a cough than for a crash. */
  bang(strength, seconds = 0.6, tone = 700) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 3);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = tone;
    const gain = ctx.createGain();
    gain.gain.value = 0.5 * strength;
    src.connect(lp).connect(gain).connect(ctx.destination);
    src.start();
  },
};
