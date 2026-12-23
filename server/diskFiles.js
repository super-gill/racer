/** The game's files from the project folder (or from inside the desktop app), for startHost in host.js. */
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const diskFiles = {
  async open(relative) {
    const file = path.join(ROOT, ...relative.split('/'));
    const info = await stat(file);
    if (!info.isFile()) return null;
    return { size: info.size, pipe: (res, start, end) => createReadStream(file, { start, end }).pipe(res) };
  },
};
