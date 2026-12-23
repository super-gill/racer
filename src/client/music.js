/**
 * Music. Each setting has a playlist (public/music/playlist.json): the menus and workshop, and
 * one per kind of track. The game asks for a setting with music.play(setting); this plays that
 * setting's tracks one after another, starting each time from the next one in the list (saved in
 * this browser, so the menu doesn't always open on the same piece), and back to the start at the
 * end. A setting with one track loops it. One track crossfades into the next, and into a new
 * setting's music, so there are no gaps or hard cuts.
 *
 * To add a track: node tools/add-music.mjs <setting> <file>. See README.md, Music.
 *
 * Plays through <audio> elements, which stream the file instead of decoding all three minutes
 * into memory. Browsers only allow sound after a key press or click, so nothing is heard before
 * the first one; music.unlock() on that press starts it.
 */
import { trackDef } from '../shared/tracks.js';
import { storage } from './storage.js';

/** The playlist a race track uses: its music field in shared/tracks.js. */
export const settingForTrack = (trackId) => trackDef(trackId).music || 'desert';

const BASE = '/music/';
const CROSSFADE = 4;            // seconds: one play into the next
const SWITCH_FADE = 1.5;        // seconds: into another setting's music
const TICK = 100;               // ms between volume updates
export const VOLUME_STEPS = [0, 0.2, 0.4, 0.6, 0.8, 1];
const VOLUME_KEY = 'pod-proto.music-volume';
const NEXT_KEY = 'pod-proto.music-next';        // { setting: index of the track to start with next time }
const RESUME_KEY = 'pod-proto.music-resume';    // where the music was when the page closed (menu to workshop and back)
const RESUME_WITHIN_MS = 30000;

const load = (key, fallback) => { try { return JSON.parse(storage.getItem(key)) ?? fallback; } catch { return fallback; } };
const save = (key, value) => { try { storage.setItem(key, JSON.stringify(value)); } catch { /* not saved, still applied */ } };

let playlists = null;          // from playlist.json, once fetched
const playlistsReady = fetch(`${BASE}playlist.json`)
  .then((r) => (r.ok ? r.json() : {}))
  .catch(() => ({}))
  .then((p) => { playlists = p; });

/**
 * One playing track: an <audio> element and its fade. level is 0..1 of the music volume; it
 * moves towards target at rate per second.
 */
function makeVoice(src, startAt = 0) {
  const el = new Audio(BASE + src);
  el.preload = 'auto';
  el.volume = 0;
  const voice = { el, src, level: 0, target: 1, rate: 1 / SWITCH_FADE, next: false };
  if (startAt > 0) el.addEventListener('loadedmetadata', () => { if (startAt < el.duration - CROSSFADE * 2) el.currentTime = startAt; }, { once: true });
  return voice;
}

export const music = {
  volume: load(VOLUME_KEY, 0.6),
  muted: false,                  // N: all sound off (commands.js sets this with the engine sounds)
  ducked: false,                 // quieter while paused
  setting: null,                 // the setting asked for
  unlocked: false,
  voices: [],                    // the playing track, plus any fading out

  /** Starts sound after the first key press or click. */
  unlock() {
    if (this.unlocked) return;
    this.unlocked = true;
    for (const v of this.voices) { v.level = 0; v.el.play().catch(() => {}); }   // fade in from silence
  },

  /** Plays a setting's music ('menu', 'desert', 'foundry', 'flats', 'stadium'), fading from whatever was on. */
  play(setting) {
    if (setting === this.setting) return;
    this.setting = setting;
    for (const v of this.voices) fadeOut(v, SWITCH_FADE);
    this.start(setting);
  },

  /** Starts the setting's next track (or where it left off on the last page, if that was moments ago). */
  async start(setting, fade = SWITCH_FADE) {
    await playlistsReady;
    if (setting !== this.setting) return;            // asked for something else meanwhile
    const list = playlists?.[setting];
    if (!list?.length) return;
    let src;
    let startAt = 0;
    const resume = load(RESUME_KEY, null);
    if (resume && resume.setting === setting && list.includes(resume.src) && Date.now() - resume.at < RESUME_WITHIN_MS) {
      src = resume.src;
      startAt = resume.time;
      save(RESUME_KEY, null);
    } else {
      const next = load(NEXT_KEY, {});
      const k = (next[setting] ?? 0) % list.length;
      src = list[k];
      save(NEXT_KEY, { ...next, [setting]: (k + 1) % list.length });
    }
    const voice = makeVoice(src, startAt);
    voice.rate = 1 / fade;
    this.voices.push(voice);
    if (this.unlocked) voice.el.play().catch(() => {});
  },

  /** Volume steps: off, 20% ... 100%. Returns the new volume. */
  cycleVolume(step = 1) {
    const k = VOLUME_STEPS.findIndex((v) => Math.abs(v - this.volume) < 0.01);
    const next = VOLUME_STEPS[Math.min(VOLUME_STEPS.length - 1, Math.max(0, (k < 0 ? 2 : k) + step))];
    this.setVolume(step > 0 && k === VOLUME_STEPS.length - 1 ? 0 : next);
    return this.volume;
  },
  setVolume(v) {
    this.volume = Math.min(1, Math.max(0, v));
    save(VOLUME_KEY, this.volume);
  },
  /** "Music: 60%" or "Music: off". */
  label() { return `Music: ${this.volume > 0 ? `${Math.round(this.volume * 100)}%` : 'off'}`; },

  tick(dt) {
    const loudness = this.muted ? 0 : this.volume * this.volume * (this.ducked ? 0.4 : 1);   // squared: steps sound even
    for (const v of this.voices) {
      v.level += Math.sign(v.target - v.level) * Math.min(Math.abs(v.target - v.level), v.rate * dt);
      v.el.volume = Math.min(1, Math.max(0, v.level * loudness));
      // Near the end, crossfade into the setting's next track (or the same one again).
      const left = v.el.duration - v.el.currentTime;
      if (!v.next && v.target > 0 && Number.isFinite(left) && (left < CROSSFADE || v.el.ended)) {
        v.next = true;
        fadeOut(v, Math.max(0.2, left));
        this.start(this.setting, CROSSFADE);
      }
    }
    const done = this.voices.filter((v) => v.target === 0 && (v.level <= 0 || v.el.ended));
    for (const v of done) { v.el.pause(); v.el.removeAttribute('src'); v.el.load(); }
    this.voices = this.voices.filter((v) => !done.includes(v));
  },

  /** Remembers where the music is, so the next page (menu to workshop and back) carries on from there. */
  remember() {
    const v = this.voices.find((x) => x.target > 0);
    if (v && this.unlocked) save(RESUME_KEY, { setting: this.setting, src: v.src, time: v.el.currentTime, at: Date.now() });
  },
};

function fadeOut(voice, seconds) {
  voice.target = 0;
  voice.next = true;
  voice.rate = Math.max(voice.level, 0.01) / seconds;
}

let last = performance.now();
setInterval(() => {
  const now = performance.now();
  music.tick(Math.min(1, (now - last) / 1000));
  last = now;
}, TICK);
addEventListener('pagehide', () => music.remember());
// Clicks count as well as keys (the menus and workshop are clickable).
for (const type of ['keydown', 'pointerdown']) addEventListener(type, () => music.unlock(), { capture: true });
