/**
 * Builds dist/site: the game as a plain website, for GitHub Pages or any other web server.
 * Run with npm run build:site. Everything but LAN races works there, since those need the host.
 */
import { copyFile, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { gameFiles, ROOT, toKey } from './gameFiles.mjs';

const SITE = path.join(ROOT, 'dist', 'site');

/** Where the pages look for each folder (the same places as ROUTES in server/host.js). */
const PLACES = [
  ['public/', ''],
  ['src/client/', 'client/'],
  ['src/shared/', 'shared/'],
  ['node_modules/three/', 'vendor/three/'],
];

/** The desktop app's page for moving a career over, no use on a website. */
const LEFT_OUT = new Set(['public/transfer.html', 'src/client/transfer.js']);

await rm(SITE, { recursive: true, force: true });
let count = 0, bytes = 0;
for (const file of [...await gameFiles(), path.join(ROOT, 'node_modules/three/LICENSE')]) {
  const key = toKey(file);
  if (LEFT_OUT.has(key)) continue;
  const place = PLACES.find(([from]) => key.startsWith(from));
  if (!place) throw new Error(`No place on the website for ${key}`);
  const target = path.join(SITE, place[1] + key.slice(place[0].length));
  await mkdir(path.dirname(target), { recursive: true });
  if (key.endsWith('.html')) {
    // Tells the game there is no host, so it leaves Multiplayer out (menuPages.js).
    const page = await readFile(file, 'utf8');
    if (!page.includes('<html lang="en">')) throw new Error(`${key} has no <html lang="en"> to mark`);
    await writeFile(target, page.replace('<html lang="en">', '<html lang="en" data-site="solo">'));
  } else await copyFile(file, target);
  count++;
  bytes += (await stat(target)).size;
}
console.log(`Built dist/site: ${count} files, ${(bytes / 1e6).toFixed(1)} MB`);
