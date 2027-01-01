/**
 * Where the career, settings and builds are kept: this browser's localStorage, or in the desktop app its
 * save file. Same three calls either way.
 *
 * The app's window gets `desktop` from desktop/preload.cjs. In a browser it is null.
 */

/** @type {null | { load: () => Record<string, string>, save: (key: string, value: string | null) => boolean,
 *   transfer: () => Promise<string>, quit: () => void }} */
export const desktop = /** @type {any} */ (globalThis).podRacerDesktop ?? null;

/** The save file's entries, by key. Read once as the page opens, then kept in step with every change. */
function fileStorage() {
  const kept = new Map(Object.entries(desktop.load()));
  const write = (key, value) => { if (!desktop.save(key, value)) throw new Error('The save file could not be written'); };
  return {
    getItem: (key) => kept.get(key) ?? null,
    setItem(key, value) { write(key, String(value)); kept.set(key, String(value)); },
    removeItem(key) { write(key, null); kept.delete(key); },
  };
}

/** Can the browser's storage be read at all? A full one can, and must be, as there is a career in it. */
function reachable() {
  try { localStorage.getItem('pod-proto.test'); return true; } catch { return false; }
}

/** Kept by this page alone, so a career can at least be played until it is closed. */
function memoryStorage() {
  const entries = new Map();
  return { getItem: (key) => entries.get(key) ?? null, setItem: (key, value) => { entries.set(key, String(value)); }, removeItem: (key) => { entries.delete(key); } };
}

const kept = desktop ? fileStorage() : null;
const memory = memoryStorage();
/** Where things are kept. Looked up at each call, and writing can still throw (a full one): the callers catch that. */
const place = () => kept ?? (reachable() ? localStorage : memory);
/** Does the browser refuse to keep anything (blocked cookies, some private windows)? Then it lasts as long as the page is open. */
export const nothingKept = () => place() === memory;
export const storage = {
  getItem: (key) => place().getItem(key),
  setItem: (key, value) => place().setItem(key, value),
  removeItem: (key) => place().removeItem(key),
};
