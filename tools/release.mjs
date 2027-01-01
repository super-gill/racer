/**
 * Makes a new version out of the notes in changes/:
 *
 *   npm run release              0.133.0 becomes 0.134.0
 *   npm run release -- 1.0.0     or the version you say
 *
 * Puts the notes at the top of CHANGELOG.md, sets the version everywhere it is written, and deletes the notes.
 * It only changes files: look them over, then commit them as a pull request of their own.
 */
import { existsSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';

const at = (file) => new URL(`../${file}`, import.meta.url);
const read = (file) => readFileSync(at(file), 'utf8');
const stop = (why) => { console.error(why); process.exit(1); };

const now = JSON.parse(read('package.json')).version;
const [major, minor] = now.split('.').map(Number);
const next = process.argv[2] ?? `${major}.${minor + 1}.0`;
if (!/^\d+\.\d+\.\d+$/.test(next) || next === now) stop(`"${next}" can't be the version after ${now}.`);

const notes = existsSync(at('changes/')) ? readdirSync(at('changes/')).filter((f) => f.endsWith('.md')).sort() : [];
if (!notes.length) stop('There are no notes in changes/, so there is nothing to release.');

/** What the notes say under each heading, in the changelog's order. Text above a note's first heading goes first. */
const parts = new Map(['', 'Added', 'Changed', 'Fixed', 'Removed'].map((name) => [name, []]));
for (const file of notes) {
  const [intro, ...sections] = `\n${read(`changes/${file}`).replace(/\r/g, '').trim()}`.split(/\n### /);
  if (intro.trim()) parts.get('').push(intro.trim());
  for (const section of sections) {
    const [name, ...lines] = section.split('\n');
    if (!parts.has(name.trim())) parts.set(name.trim(), []);
    parts.get(name.trim()).push(lines.join('\n').trim());
  }
}
const entry = [`## [${next}] - ${new Date().toISOString().slice(0, 10)}`];
for (const [name, texts] of parts) if (texts.length) entry.push(name ? `### ${name}\n${texts.join('\n')}` : texts.join('\n\n'));

/** Everything is worked out before anything is written, so a surprise leaves the files as they were. */
function swap(file, from, to, times = 1) {
  let text = read(file);
  for (let i = 0; i < times; i++) {
    if (!text.includes(from)) stop(`${file} doesn't say ${from.trim()} where it should.`);
    text = text.replace(from, () => to);
  }
  return [file, text];
}
const written = [
  swap('CHANGELOG.md', '\n## [', `\n${entry.join('\n\n')}\n\n## [`),
  swap('package.json', `"version": "${now}"`, `"version": "${next}"`),
  swap('package-lock.json', `"version": "${now}"`, `"version": "${next}"`, 2),   // the game's own two come first
  swap('src/shared/config.js', `VERSION = '${now}'`, `VERSION = '${next}'`),
];
for (const [file, text] of written) writeFileSync(at(file), text);
for (const file of notes) unlinkSync(at(`changes/${file}`));
console.log(`${next}, from ${notes.join(', ')}`);
