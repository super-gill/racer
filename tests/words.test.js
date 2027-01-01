/**
 * Checks that what players and visitors read uses the game's own words (CLAUDE.md, "The game's words").
 * Comments and names in the code are left alone, so this looks only for how the words appear in sentences.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';

/** Never right, in text or code. */
const NEVER = [/\bpod ?rac(?:er|ers|ing)\b/i, /Old Empire/i, /\bdroids?\b(?!')/i];
/** In a page, or in the code's text: "Pod" (in the code only the class is called that), or "pod" after a word that only English puts there. */
const IN_TEXT = [/(?<!class |new |import \{ )\bPods?\b/, /\b(?:a|an|the|your|my|this|that|another|every|any|each|their|its|own|other|whole|worn|no) pods?\b/i];
/** Names the saves and the installed app are known by. They stay. */
const KEPT = /PodRacer(?=')|podRacerDesktop|PODRACER_DATA|supergill\.podracer/g;

const files = (dir, ending) => readdirSync(new URL(`../${dir}/`, import.meta.url)).filter((f) => ending.test(f)).map((f) => `${dir}/${f}`);
const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
/** Without comments, keeping the line numbers. */
const bare = (text) => text.replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, (c) => c.replace(/[^\n]/g, '')).replace(/(^|\s)\/\/.*$/gm, '$1');

const found = [];
function look(file, text, rules) {
  text.replace(KEPT, '').split('\n').forEach((line, i) => {
    for (const rule of rules) { const m = line.match(rule); if (m) found.push(`${file}:${i + 1} says "${m[0]}"`); }
  });
}
for (const file of [...files('src/client', /\.js$/), ...files('src/shared', /\.js$/), ...files('server', /\.js$/), ...files('desktop', /js$/), ...files('public', /\.(html|txt)$/)]) look(file, bare(read(file)), [...NEVER, ...IN_TEXT]);
// In the README, the changelog and the notes waiting to go in it, `code` and paths keep their names.
const notes = existsSync(new URL('../changes/', import.meta.url)) ? files('changes', /\.md$/) : [];
for (const file of ['README.md', 'CHANGELOG.md', 'LICENSE-ASSETS.md', ...notes]) look(file, read(file).replace(/`[^`\n]+`/g, '').replace(/PodRacer(?:\.exe|\\)/g, ''), [...NEVER, ...IN_TEXT]);
look('package.json', read('package.json'), NEVER);

for (const line of found) console.log(`  FAIL ${line}`);
console.log(found.length ? `${found.length} old words: see "The game's words" in CLAUDE.md` : 'The words are the game\'s own.');
process.exit(found.length ? 1 : 0);
