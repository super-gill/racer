/** Lists the files the game's pages load, for the builds that carry them: PodRacer.exe and the website. */
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Folders served whole (see ROUTES in server/host.js). */
const SERVED_FOLDERS = ['public', 'src/client', 'src/shared'];
const THREE_ENTRY = 'node_modules/three/build/three.module.js';

/** A file's path in the project, with forward slashes. */
export const toKey = (abs) => path.relative(ROOT, abs).split(path.sep).join('/');

async function filesUnder(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...await filesUnder(full));
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

/**
 * Three.js files the game loads: the main module plus each three/addons file the pages and
 * client import, and anything those import by relative path. Not the whole package (about 30 MB).
 */
async function threeFiles(gameFiles) {
  const wanted = new Set([path.join(ROOT, THREE_ENTRY)]);
  for (const file of gameFiles.filter((f) => /\.(js|html)$/.test(f))) {
    const text = await readFile(file, 'utf8');
    for (const [, addon] of text.matchAll(/['"]three\/addons\/([\w/.-]+\.js)['"]/g)) {
      wanted.add(path.join(ROOT, 'node_modules/three/examples/jsm', addon));
    }
  }
  const queue = [...wanted];
  while (queue.length) {
    const file = queue.pop();
    const text = await readFile(file, 'utf8');
    for (const [, rel] of text.matchAll(/(?:from|import)\s*['"](\.{1,2}\/[^'"]+)['"]/g)) {
      const dep = path.resolve(path.dirname(file), rel);
      if (!wanted.has(dep)) { wanted.add(dep); queue.push(dep); }
    }
  }
  return [...wanted];
}

/** Every file the game's pages load, as full paths. */
export async function gameFiles() {
  const own = (await Promise.all(SERVED_FOLDERS.map((d) => filesUnder(path.join(ROOT, d))))).flat();
  return [...own, ...await threeFiles(own)];
}
