/**
 * The desktop app's save file: the career, settings and builds, as { key: text } under the names the
 * browser version uses. Written to a new file that then replaces the old one, so a crash or power cut
 * part way can't leave half a save. The save before the last start is kept beside it.
 */
import { closeSync, copyFileSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, writeSync } from 'node:fs';
import path from 'node:path';

const PREFIX = 'pod-proto.';
const MAX_TEXT = 2_000_000;                  // far more than any career: stops a runaway write
const FILE = 'saves.json';

const isEntry = ([key, value]) => key.startsWith(PREFIX) && key.length <= 80 && typeof value === 'string' && value.length <= MAX_TEXT;

/** The entries in a parsed save that are the game's, or null if it isn't a save at all. */
export function cleanEntries(raw) {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  return Object.fromEntries(Object.entries(raw).filter(isEntry));
}

/** Puts the new file in place. On Windows a virus scanner can hold a file for a moment: try again a few times. */
function moveOver(from, to) {
  for (let tries = 0; ; tries++) {
    try { renameSync(from, to); return; } catch (err) {
      if (tries >= 5 || !['EPERM', 'EACCES', 'EBUSY'].includes(err.code)) throw err;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 30);
    }
  }
}

export function openSaves(folder, log = console.error) {
  const file = path.join(folder, FILE), backup = path.join(folder, 'saves.backup.json');
  mkdirSync(folder, { recursive: true });
  let saves = {};

  const read = (from) => {
    let text;
    try { text = readFileSync(from, 'utf8'); } catch (err) { if (err.code === 'ENOENT') return null; throw err; }
    try { return cleanEntries(JSON.parse(text)) ?? 'broken'; } catch { return 'broken'; }
  };
  const main = read(file);
  if (main && main !== 'broken') {
    saves = main;
    try { copyFileSync(file, backup); } catch (err) { log(err); }
  } else {
    if (main === 'broken') copyFileSync(file, path.join(folder, `saves.broken-${Date.now()}.json`));
    const old = read(backup);
    if (old && old !== 'broken') saves = old;
  }

  function write(next) {
    const temp = `${file}.new`;
    try {
      const fd = openSync(temp, 'w');
      try { writeSync(fd, JSON.stringify(next, null, 1)); fsyncSync(fd); } finally { closeSync(fd); }
      moveOver(temp, file);
      saves = next;
      return true;
    } catch (err) { log(err); return false; }
  }

  return {
    file,
    all: () => ({ ...saves }),
    /** Saves one entry, or removes it if value is null. False if it couldn't be. */
    save(key, value) {
      if (value === null) { const { [key]: _gone, ...rest } = saves; return write(rest); }
      return isEntry([key, value]) && write({ ...saves, [key]: value });
    },
    /** Replaces everything with a browser's entries, keeping a copy of what was here. */
    replace(entries) {
      try { copyFileSync(file, path.join(folder, `saves.before-transfer-${Date.now()}.json`)); } catch (err) { if (err.code !== 'ENOENT') { log(err); return false; } }
      return write(entries);
    },
  };
}
