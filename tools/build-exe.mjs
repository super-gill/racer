/**
 * Builds dist/PodRacer.exe: one Windows program that runs the host and opens the game, with no
 * Node.js install needed. Run with npm run build:exe, on Windows, macOS or Linux.
 *
 * It uses Node's single executable applications feature: the host (server/launcher.js and what
 * it imports) is bundled into one script with esbuild, the game's files are added as assets,
 * and both are injected into a copy of the Windows node.exe of the same Node version as the one
 * running this script. Off Windows, that node.exe is downloaded from nodejs.org and checked
 * against its published SHA-256 (cached in dist/cache).
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { inject } from 'postject';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const WORK = path.join(DIST, 'build');
const CACHE = path.join(DIST, 'cache');
const EXE = path.join(DIST, 'PodRacer.exe');
const SEA_FUSE = 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2';

/** Folders served whole (see ROUTES in server/host.js). */
const SERVED_FOLDERS = ['public', 'src/client', 'src/shared'];
const THREE_ENTRY = 'node_modules/three/build/three.module.js';

const toKey = (abs) => path.relative(ROOT, abs).split(path.sep).join('/');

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

async function sha256(file) {
  return createHash('sha256').update(await readFile(file)).digest('hex');
}

/** A Windows x64 node.exe of exactly this Node version. */
async function windowsNode() {
  if (process.platform === 'win32' && process.arch === 'x64') return process.execPath;
  const version = process.version;
  const cached = path.join(CACHE, `node-${version}-win-x64.exe`);
  const base = `https://nodejs.org/dist/${version}`;
  const sums = await (await fetch(`${base}/SHASUMS256.txt`)).text();
  const expected = sums.split('\n').find((line) => line.endsWith(' win-x64/node.exe'))?.split(/\s+/)[0];
  if (!expected) throw new Error(`No win-x64/node.exe listed for Node ${version}`);
  if (!(await stat(cached).catch(() => null)) || (await sha256(cached)) !== expected) {
    console.log(`Downloading node.exe ${version} for Windows...`);
    const res = await fetch(`${base}/win-x64/node.exe`);
    if (!res.ok) throw new Error(`Download failed: ${res.status} ${res.statusText}`);
    await mkdir(CACHE, { recursive: true });
    await writeFile(cached, Buffer.from(await res.arrayBuffer()));
    if ((await sha256(cached)) !== expected) throw new Error('Downloaded node.exe does not match its SHA-256');
  }
  return cached;
}

/**
 * Removes the Authenticode signature from a Windows .exe (in place). Injecting changes the
 * file, which would leave node.exe's signature broken; an unsigned program is the honest state.
 * Same as signtool remove /s: clear the certificate table entry and cut the table off the end.
 */
async function removeSignature(file) {
  const data = await readFile(file);
  const pe = data.readUInt32LE(0x3c);
  if (data.toString('latin1', pe, pe + 4) !== 'PE\0\0') throw new Error(`${file} is not a Windows program`);
  const optional = pe + 24;
  const magic = data.readUInt16LE(optional);
  const directories = optional + (magic === 0x20b ? 112 : 96);
  const security = directories + 4 * 8;                 // data directory 4: the certificate table
  const offset = data.readUInt32LE(security);
  const size = data.readUInt32LE(security + 4);
  if (!offset || !size) return;
  if (offset + size < data.length - 8) throw new Error('Signature is not at the end of the file');
  data.writeUInt32LE(0, security);
  data.writeUInt32LE(0, security + 4);
  await writeFile(file, data.subarray(0, offset));
}

async function main() {
  await rm(WORK, { recursive: true, force: true });
  await mkdir(WORK, { recursive: true });

  // 1. The host as one CommonJS script (what Node's single executable feature runs).
  const script = path.join(WORK, 'launcher.cjs');
  await build({
    entryPoints: [path.join(ROOT, 'server/launcher.js')],
    outfile: script,
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: `node${process.versions.node.split('.')[0]}`,
    external: ['bufferutil', 'utf-8-validate'],          // optional ws speed-ups; ws works without them
    logLevel: 'warning',
  });

  // 2. The game's files, and a manifest listing them.
  const gameFiles = (await Promise.all(SERVED_FOLDERS.map((d) => filesUnder(path.join(ROOT, d))))).flat();
  const files = [...gameFiles, ...await threeFiles(gameFiles)];
  const assets = Object.fromEntries(files.map((f) => [toKey(f), f]));
  const manifest = path.join(WORK, 'manifest.json');
  await writeFile(manifest, JSON.stringify(Object.keys(assets).sort()));
  assets['manifest.json'] = manifest;

  // 3. The blob that goes inside the .exe.
  const blob = path.join(WORK, 'sea-prep.blob');
  const config = path.join(WORK, 'sea-config.json');
  await writeFile(config, JSON.stringify({
    main: script,
    output: blob,
    disableExperimentalSEAWarning: true,
    useSnapshot: false,
    useCodeCache: false,                 // code cache is tied to the building machine's platform
    assets,
  }, null, 2));
  execFileSync(process.execPath, ['--experimental-sea-config', config], { stdio: 'inherit' });

  // 4. Inject it into a copy of node.exe.
  await copyFile(await windowsNode(), EXE);
  await removeSignature(EXE);
  await inject(EXE, 'NODE_SEA_BLOB', await readFile(blob), { sentinelFuse: SEA_FUSE });

  const size = (await stat(EXE)).size / 1024 / 1024;
  console.log(`Built ${path.relative(ROOT, EXE)} (${size.toFixed(0)} MB, ${files.length} game files, Node ${process.version}).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
