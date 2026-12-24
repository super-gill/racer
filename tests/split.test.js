/**
 * Keeps the simulation (src/shared) separate from everything that shows it. It runs the same with nobody watching:
 * no drawing, no page, no clock, and nothing from src/client.
 *
 * This reads the code. The other half, that nothing outside a simulation step changes a pod, needs a race on
 * screen: the `split` part of ui.test.js.
 */
import { readdirSync, readFileSync } from 'node:fs';

const SHARED = new URL('../src/shared/', import.meta.url);

/** Packages a file may use. Three.js only for the maths of the track's curves. */
const PACKAGES = { 'track.js': ['three'] };
/** All that may be used of Three.js there. */
const THREE_MATHS = ['CatmullRomCurve3', 'Vector3'];

/** Belongs to the page, the clock or the machine. `window` is also an ordinary variable name, so only its use as an object counts. */
const OUTSIDE = new RegExp(`(?<![.\\w$])(?:window\\s*(?:\\?\\.|[.[])|(?:${[
  'document', 'globalThis', 'self', 'navigator', 'location', 'localStorage', 'sessionStorage', 'fetch', 'WebSocket', 'Image', 'Audio', 'AudioContext',
  'performance', 'Date', 'requestAnimationFrame', 'setTimeout', 'setInterval', 'queueMicrotask', 'process', 'require',
].join('|')})\\b(?!\\s*:))`, 'g');

/** The code without its comments, and without what its texts say unless `texts`. Lines stay where they were. */
const strip = (code, texts) => code.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"/g,
  (m) => (m[0] === '/' ? m.replace(/[^\n]/g, ' ') : texts ? m : m[0].padEnd(m.length - 1) + m[0]));

/** `import ... from 'x'`, `export ... from 'x'`, `import 'x'` and `import('x')`. */
const IMPORTS = /^[ \t]*(?:import|export)\b[^;'"=(]*(['"])([^'"]*)\1|\bimport\s*\(\s*(['"]?)([^'")]*)\3/gm;

/** What is wrong with one file of src/shared: [line, text] each. */
export function breaches(name, source) {
  const code = strip(source, false), found = [];
  const report = (at, text) => found.push([code.slice(0, at).split('\n').length, text]);
  for (const m of strip(source, true).matchAll(IMPORTS)) {
    const from = m[2] ?? m[4];
    if (!/^\.\/[\w-]+\.js$/.test(from) && !PACKAGES[name]?.includes(from)) report(m.index, `imports ${from}`);
  }
  for (const m of code.matchAll(OUTSIDE)) report(m.index, `uses ${m[0].replace(/\W+$/, '')}`);
  for (const m of code.matchAll(/\bTHREE\.(\w+)/g)) if (!THREE_MATHS.includes(m[1])) report(m.index, `uses THREE.${m[1]}`);
  return found;
}

const errors = [];
const files = readdirSync(SHARED).filter((f) => f.endsWith('.js'));
for (const file of files) for (const [line, text] of breaches(file, readFileSync(new URL(file, SHARED), 'utf8'))) errors.push(`src/shared/${file}:${line} ${text}`);

// The check itself: it sees what it should, and nothing in comments, texts or ordinary names.
const sees = (code, name = 'x.js') => breaches(name, code).length;
for (const bad of ["import { hud } from '../client/hud.js';", "import * as THREE from 'three';", "import {\n  hud,\n} from \"../client/hud.js\";", "export { hud } from '../client/hud.js';", "import '../client/hud.js';", "const m = await import('../client/hud.js');", 'const t = Date.now();', 'if (window.innerWidth) go();', 'x = document.title;', 'setTimeout(go, 5);']) {
  if (!sees(bad)) errors.push(`the check misses: ${bad}`);
}
if (!sees('new THREE.Mesh();', 'track.js')) errors.push('the check misses drawing in track.js');
for (const good of ["import { tuning } from './tuning.js';", '// document, Date.now() and window.x', "const say = 'window.open the document';", 'const lo = hint - window;', "say(from 'burner')", 'pod.location = 3;']) {
  if (sees(good)) errors.push(`the check is wrong about: ${good}`);
}

if (errors.length) {
  console.error(`FAIL: the simulation (src/shared) must run without the page, the clock or src/client:\n  ${errors.join('\n  ')}`);
  process.exit(1);
}
console.log(`ok   the simulation stands on its own (${files.length} files)`);
