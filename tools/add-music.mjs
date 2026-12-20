/**
 * Adds music to the game: node tools/add-music.mjs <setting> <file> [file...]
 *
 *   setting   menu, desert, foundry, flats or stadium (see SETTINGS in src/client/music.js)
 *   file      any audio or video file ffmpeg can read (.mp3, .wav, .mp4 with a soundtrack...)
 *
 * Each file is converted to public/music/<setting>/<name>.ogg and added to the end of that
 * setting's list in public/music/playlist.json, which the game plays in turn. Conversion:
 * silence trimmed off both ends (so the crossfade into the next play has no gap), loudness
 * evened out to the same level as the other tracks, Opus at 80 kbit/s (about 1.8 MB for three
 * minutes). Needs ffmpeg on the PATH. Running it again on the same file replaces it.
 *
 * To take a track out, delete its .ogg and its line in playlist.json.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MUSIC = path.join(ROOT, 'public', 'music');
const PLAYLIST = path.join(MUSIC, 'playlist.json');
const SETTINGS = ['menu', 'desert', 'foundry', 'flats', 'stadium'];
const TARGET_LUFS = -18;      // every track ends up this loud (integrated loudness)
const BITRATE = '80k';
const TRIM = 'silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.05';
// Trim the start, then the end (reverse, trim the new start, reverse back).
const TRIM_BOTH = `${TRIM},areverse,${TRIM},areverse`;

const [setting, ...files] = process.argv.slice(2);
if (!SETTINGS.includes(setting) || !files.length) {
  console.error(`Usage: node tools/add-music.mjs <${SETTINGS.join('|')}> <file> [file...]`);
  process.exit(1);
}

const slug = (file) => path.basename(file, path.extname(file))
  .replace(/^(menu|desert|foundry|salt ?flats|stadium)[_ -]+/i, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'track';

/** Integrated loudness of the file once trimmed, in LUFS (loudnorm reports it on stderr). */
function loudness(file) {
  const run = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-vn',
    '-af', `${TRIM_BOTH},loudnorm=print_format=json`, '-f', 'null', '-'], { encoding: 'utf8' });
  return Number(/"input_i"\s*:\s*"(-?[\d.]+)"/.exec(run.stderr || '')?.[1]);
}

const playlist = JSON.parse(await readFile(PLAYLIST, 'utf8').catch(() => '{}'));
for (const file of files) {
  const measured = loudness(file);
  if (!Number.isFinite(measured)) { console.error(`Couldn't read the audio in ${file} (is ffmpeg installed?)`); process.exit(1); }
  const gain = (TARGET_LUFS - measured).toFixed(2);
  const name = `${setting}/${slug(file)}.ogg`;
  const out = path.join(MUSIC, name);
  await mkdir(path.dirname(out), { recursive: true });
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', file, '-vn', '-map_metadata', '-1',
    '-af', `${TRIM_BOTH},volume=${gain}dB,alimiter=limit=0.97:level=false`,
    '-c:a', 'libopus', '-b:a', BITRATE, '-vbr', 'on', '-ar', '48000', out], { stdio: 'inherit' });
  playlist[setting] = [...new Set([...(playlist[setting] || []), name])];
  const size = (await stat(out)).size / 1024 / 1024;
  console.log(`${name}: ${size.toFixed(1)} MB, loudness ${measured} LUFS -> ${TARGET_LUFS} (${gain} dB)`);
}

const ordered = Object.fromEntries(SETTINGS.map((s) => [s, playlist[s] || []]));
await writeFile(PLAYLIST, JSON.stringify(ordered, null, 2) + '\n');
console.log(`Updated ${path.relative(ROOT, PLAYLIST)}`);
