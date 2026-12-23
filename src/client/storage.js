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

// Looked up at each call, as reading localStorage can throw where the browser blocks it: the callers catch that.
const kept = desktop ? fileStorage() : null;
export const storage = {
  getItem: (key) => (kept ?? localStorage).getItem(key),
  setItem: (key, value) => (kept ?? localStorage).setItem(key, value),
  removeItem: (key) => (kept ?? localStorage).removeItem(key),
};
