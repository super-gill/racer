/**
 * Turns the descriptions in src/shared/roadRange.js into finished machines, and shows them to you for approval:
 *   node tools/new-machines.mjs                 everything, for the whole range (about five minutes)
 *   node tools/new-machines.mjs errand ticket   the same, but only these are flown and photographed
 *
 *   1  measures every body as it is drawn (tools/shape-cards.mjs), which gives each its drag, weight and price
 *   2  finds the rivals for each machine's own cup, and its racers for the class trophies, and writes src/shared/roadCups.js
 *   3  has a computer pilot fly every version of it alone, and flags any whose pace is not what its rating promises. Then it
 *      runs its cup, and flags one that too few machines finish
 *   4  photographs it on the road, as a racer and up close: machine-sheets/<maker>.jpg, and all.jpg with the lot
 *
 * --cups, --fly or --shoot does only that. What needs a person is the picture sheet, and whatever has been flagged. Nothing
 * is balanced behind your back: a machine that is wrong is put right in its description, its drawing or the parts.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const at = (path) => new URL(`../${path}`, import.meta.url), file = at('src/shared/roadCups.js');

/* ---------- The rivals ---------- */

/** How far under its limit each machine of a one-model cup is, the quickest first (specials.js CUP_GRID), and each of a model's three racers for a trophy. */
const UNDER = [2, 3, 5, 6, 9], TROPHY_UNDER = [3, 8, 20];
/** How far a cup lets a machine be tuned past the one that is sold, in rating points: an engine and a strip-down for a touring machine, and some breathing too for a GT. */
const ROOM = { touring: 40, gt: 54 };
/** What a part costs a build in the search: changing it at all, its price (credits for 1 point), and flying the engine a rival already has. */
const CHANGE = 0.5, CREDITS = 1500, SAME = 1.5;
/** Nobody races on scrap, or without fins or brakes, and they keep the tank it came with: a bigger one rates up to 1.5% more than it flies, as its weight tells in the bends. */
const never = (parts, slot, id) => !!parts[slot][id].roll || id === 'none' || slot === 'tank';

async function rivals(ids) {
  const { MODELS, STEPS } = await import('../src/shared/roadMachines.js'), { ratingAsNew } = await import('../src/shared/podBuild.js');
  const { improve, misfit } = await import('../src/shared/partPicker.js'), { newPrice } = await import('../src/shared/garage.js');
  const { gridSpec, CUP_GRID, TROPHIES } = await import('../src/shared/specials.js'), { PARTS } = await import('../src/shared/parts.js');
  return ids.map((model) => {
    const { parts: sold, steps, races } = MODELS[model], all = Object.keys(steps);
    /** A build with these steps done that rates this, as what isn't as it is sold. raced: it needs racing engines for its papers. */
    const build = (prep, target, taken, raced = false) => {
      const cost = (parts) => Object.keys(sold).reduce((sum, slot) => sum + (parts[slot] === sold[slot] ? 0 : CHANGE + newPrice(slot, parts[slot]) / CREDITS), 0)
        + Object.entries(parts).filter(([slot, id]) => id !== sold[slot] && never(PARTS, slot, id)).length * 10 + (taken.has(parts.engines) ? SAME : 0) + (raced && parts.engines === sold.engines ? 50 : 0)
        + misfit(gridSpec({ model, prep, parts, cond: 1 }), target, 1);
      const parts = improve(sold, cost);
      taken.add(parts.engines);
      return Object.fromEntries(Object.entries(parts).filter(([slot, id]) => id !== sold[slot]));
    };
    const road = ratingAsNew(gridSpec({ model, prep: [], parts: {} })), limit = Math.round((road + ROOM[races]) / 5) * 5, used = new Set(), papers = all.some((step) => STEPS[step].papers);
    const grid = CUP_GRID.map(([, n], i) => build(all.slice(0, n), limit - UNDER[i], used, papers && n >= all.length));
    const raced = new Set();
    return [model, { limit, grid }, TROPHY_UNDER.map((under) => build(all, TROPHIES[races] - under, raced, true))];
  });
}

/* ---------- The pilots ---------- */

/** Where a machine is flown on its own: slow, middling and fast. Each this many times. */
const ROUTES = ['gully', 'crossroads', 'foundry', 'desert', 'flats', 'crustbreak'], TIMES = 2;
/** A rating point is this much pace (podBuild.js RATING_SCALE). A version further from what it promises than this is flagged. */
const POINT = 1 / 800, OFF = 0.02;
/** A cup is flagged if fewer of its machines than this get home. */
const HOME = 0.8;

/** Runs a race to its end and returns the field. Every run with the same seed is the same race. */
async function race(track, drivers, seed) {
  const { setupRace, simStep, pods } = await import('../src/shared/race.js'), { drainEvents } = await import('../src/shared/events.js');
  let s = 11 + seed * 97;
  Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  setupRace([], track, undefined, { drivers });
  for (let t = 0; t < 900 && pods.some((p) => p.active); t += 1 / 120) { simStep(1 / 120); drainEvents(); }
  return pods.map((p) => (p.finished ? p.finishTime : null));
}

/** How long each version takes round each of the routes. */
async function fly(specs) {
  const out = [];
  for (const spec of specs) {
    const times = [];
    for (const track of ROUTES) for (let k = 0; k < TIMES; k++) times.push((await race(track, [{ name: 'Test', spec, lane: 0, pace: 1, rough: 0, shortcut: 0.5, level: 'hard' }], k))[0]);
    out.push(times);
  }
  return out;
}

/** Runs an event with its own five and one more of the first of them. How many got home, and the gap from first to last of those, by race. */
async function runEvent(id) {
  const { specialDef, specialField } = await import('../src/shared/specials.js'), def = specialDef(id), field = specialField(def, 1), out = [];
  for (const [k, track] of def.tracks.entries()) {
    const times = (await race(track, [...field, { ...field[1], level: 'hard', lane: 1 }], k)), home = times.filter((t) => t !== null);
    out.push({ track, home: home.length, of: times.length, gap: home.length ? Math.max(...home) - Math.min(...home) : 0 });
  }
  return out;
}

/* ---------- The picture sheet ---------- */

const VIEWS = [
  { title: 'On the road', race: false, view: { from: [1, 0.5, 1.05] } }, { title: 'Racing', race: true, view: { from: [1, 0.5, 1.05] } },
  { title: 'The cabin', race: false, view: { from: [1, 0.45, 1.1], part: 'cabin' } }, { title: 'From behind', race: false, view: { from: [-1, 0.5, 1.1], part: 'cabin' } },
  { title: 'As a racer', race: true, view: { from: [1, 0.45, 1.1], part: 'cabin' } }, { title: 'An engine', race: false, view: { from: [1, 0.4, 0.9], part: 'engine' } },
];
const W = 460, H = 320;
const css = `body{margin:0;padding:24px;background:#f3ebdd;color:#2a241c;font:17px/1.4 Georgia,serif;width:max-content}h1{margin:0 0 16px;font-size:34px}h2{margin:0;font-size:25px}.m{margin:0 0 28px}.v{display:flex;gap:8px;margin-top:8px}figure{margin:0}img{display:block;border-radius:6px}figcaption{font-size:14px;color:#6b5d48}.bad{color:#b3202a;font-weight:bold}.g{display:grid;grid-template-columns:repeat(5,auto);gap:14px}`;
const esc = (s) => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;');

/** @param {string[]} ids @param {Record<string, string[]>} notes the lines under each name @param {Record<string, string[]>} flags what is wrong with each */
async function sheets(ids, notes, flags) {
  const { studio } = await import('./pictures/shoot.mjs'), { MODELS } = await import('../src/shared/roadMachines.js'), { MAKERS } = await import('../src/shared/parts.js');
  const { gridSpec } = await import('../src/shared/specials.js'), { RACERS } = await import('../src/shared/roadCups.js');
  const out = at('machine-sheets/');
  mkdirSync(out, { recursive: true });
  await studio(async ({ shoot, page }) => {
    const shots = {};
    for (const id of ids) {
      const road = gridSpec({ model: id, prep: [], parts: {} }), racer = gridSpec({ model: id, prep: Object.keys(MODELS[id].steps), parts: RACERS[id][0] }, { number: 24 });
      shots[id] = [];
      for (const { race: raced, view } of VIEWS) shots[id].push(await shoot(raced ? racer : road, { ...view, w: W, h: H }));
    }
    const sheet = await /** @type {import('playwright-core').Browser} */ (page.context().browser()).newPage();
    const print = async (name, html) => {
      await sheet.setViewportSize({ width: 600, height: 400 });
      await sheet.setContent(`<style>${css}</style>${html}`);
      const box = await sheet.locator('body').boundingBox();
      await sheet.setViewportSize({ width: Math.ceil(box?.width ?? 1200), height: Math.ceil(box?.height ?? 800) });
      await sheet.screenshot({ path: new URL(`${name}.jpg`, out).pathname, type: 'jpeg', quality: 88, fullPage: true });
    };
    const figure = (src, caption) => `<figure><img src="${src}" width="${W}" height="${H}"><figcaption>${caption}</figcaption></figure>`;
    for (const maker of new Set(ids.map((id) => MODELS[id].maker))) {
      await print(maker, `<h1>${esc(MAKERS[maker].name)}</h1>${ids.filter((id) => MODELS[id].maker === maker).map((id) => `<div class="m"><h2>${esc(MODELS[id].name)}</h2><i>${esc(MODELS[id].says)}</i>
        ${notes[id].map((line) => `<div>${esc(line)}</div>`).join('')}${flags[id].map((line) => `<div class="bad">${esc(line)}</div>`).join('')}
        <div class="v">${VIEWS.map(({ title }, i) => figure(shots[id][i], title)).join('')}</div></div>`).join('')}`);
    }
    await print('all', `<h1>Road machines</h1><div class="g">${ids.map((id) => figure(shots[id][2], `<b>${esc(MAKERS[MODELS[id].maker].short)} ${esc(MODELS[id].name)}</b>`)).join('')}</div>`);
  });
}

/* ---------- The whole of it ---------- */

/** Hands jobs out to every processor. job: [what, argument]. */
async function share(jobs) {
  const out = [], queue = jobs.map((_, i) => i);
  await Promise.all(Array.from({ length: Math.min(availableParallelism(), jobs.length) }, async () => {
    for (let i = queue.shift(); i !== undefined; i = queue.shift()) {
      out[i] = await new Promise((done, fail) => new Worker(new URL(import.meta.url), { workerData: jobs[i] }).on('message', done).on('error', fail));
    }
  }));
  return out;
}

const HEAD = `/**
 * What the rivals fly in each road machine's own cup, and each model's racers for its class's trophy (specials.js), as the
 * parts that aren't what it is sold with. Data only, written by tools/new-machines.mjs: change that and run it, not this.
 */
`;
const list = (builds) => `[${builds.map((parts) => `{ ${Object.entries(parts).map(([slot, id]) => `${slot}: '${id}'`).join(', ')} }`.replace('{  }', '{}')).join(', ')}]`;
/** @param {[string, { limit: number, grid: Record<string, string>[] }, Record<string, string>[]][]} rows */
const cupsFile = (rows, range) => `${HEAD}
/** Each cup's limit, and its five, the quickest first (CUP_GRID in specials.js). @type {Record<string, { limit: number, grid: Record<string, string>[] }>} */
export const CUPS = {
${rows.filter(([id]) => range.includes(id)).map(([id, { limit, grid }]) => `  ${id}: { limit: ${limit}, grid: ${list(grid)} },\n`).join('')}};

/** Each model with every step done, up to its trophy's limit: the best, one a little off it, and one well off it. @type {Record<string, Record<string, string>[]>} */
export const RACERS = {
${rows.map(([id, , raced]) => `  ${id}: ${list(raced)},\n`).join('')}};
`;

async function main() {
  const flags_ = process.argv.slice(2), only = ['--cups', '--fly', '--shoot'].filter((f) => flags_.includes(f)), does = (what) => !only.length || only.includes(what);
  if (does('--cups')) {
    // Before anything of the game's is read here, as it all goes by the shape cards.
    console.log('Measuring the drawings');
    execFileSync(process.execPath, [at('tools/shape-cards.mjs').pathname], { stdio: ['ignore', 'ignore', 'inherit'] });
  }
  const { RANGE } = await import('../src/shared/roadRange.js'), named = flags_.filter((f) => !f.startsWith('--')), wrong = named.filter((id) => !RANGE[id]);
  if (wrong.length) throw new Error(`Not in the range: ${wrong.join(', ')}. There is: ${Object.keys(RANGE).join(', ')}`);

  if (does('--cups')) {
    console.log('Finding rivals');
    // specials.js needs a line for every model before it can be read.
    const blank = [...Object.keys(RANGE), 'weekender'].map((id) => [id, { limit: 500, grid: [{}, {}, {}, {}, {}] }, [{}, {}, {}]]);
    writeFileSync(file, cupsFile(/** @type {any} */ (blank), Object.keys(RANGE)));
    writeFileSync(file, cupsFile((await share(blank.map(([id]) => ['rivals', [id]]))).flat(), Object.keys(RANGE)));
  }

  // From here on the files are as they will be, in this thread too: nothing above has read them.
  const { MODELS } = await import('../src/shared/roadMachines.js'), { gridSpec, SPECIALS } = await import('../src/shared/specials.js');
  const { ratingAsNew, podBuild, podStats, topSpeedKmh } = await import('../src/shared/podBuild.js'), { wholePrice } = await import('../src/shared/garage.js');
  const { PRESETS } = await import('../src/shared/podPresets.js'), { RACERS } = await import('../src/shared/roadCups.js'), { MAKERS } = await import('../src/shared/parts.js');
  const ids = named.length ? named : Object.keys(MODELS);

  /** Every version of a model: as it is sold, after each step that does something, and as a racer with papers. */
  const versions = ids.flatMap((id) => {
    const steps = Object.keys(MODELS[id].steps), said = { 0: 'road', 1: 'stripped', [steps.length - 1]: 'racing systems' };
    return [...steps.slice(0, -1).concat('').map((_, n) => ({ id, name: said[n] ?? 'race bodywork', spec: gridSpec({ model: id, prep: steps.slice(0, n), parts: {} }) })),
      { id, name: 'trophy racer', spec: gridSpec({ model: id, prep: steps, parts: RACERS[id][0] }) }];
  });
  const flags = Object.fromEntries(ids.map((id) => [id, /** @type {string[]} */ ([])])), notes = Object.fromEntries(ids.map((id) => [id, /** @type {string[]} */ ([])]));
  for (const id of ids) {
    const own = versions.filter((v) => v.id === id), road = own[0].spec;
    notes[id].push(`${MAKERS[MODELS[id].maker].name}, ${MODELS[id].races === 'gt' ? 'GT' : 'Touring'}. ${wholePrice(road).toLocaleString('en')} cr, ${topSpeedKmh(podStats(road, 1))} km/h flat out.`);
    const rates = own.map(({ spec }) => ratingAsNew(spec)), masses = own.map(({ spec }) => podBuild(spec, 1).mass);
    notes[id].push(own.map(({ name }, i) => `${name} ${rates[i]} (weight ${masses[i].toFixed(2)})`).join(', '));
    rates.forEach((r, i) => i && r <= rates[i - 1] && flags[id].push(`The ${own[i].name} version is no quicker than the ${own[i - 1].name} one: ${r} against ${rates[i - 1]}`));
  }

  if (does('--fly')) {
    console.log(`Flying ${versions.length} versions round ${ROUTES.length} Grounds`);
    const events = SPECIALS.filter((e) => e.opens.some((id) => ids.includes(id))), stock = PRESETS['Redline Special'], each = 3, jobs = [];
    for (let i = 0; i < versions.length; i += each) jobs.push(['fly', versions.slice(i, i + each).map((v) => v.spec)]);
    const [[base], ...rest] = await share([['fly', [stock]], ...jobs, ...events.map((e) => ['event', e.id])]);
    const flown = rest.slice(0, jobs.length).flat(), ran = rest.slice(jobs.length);
    versions.forEach(({ id, name, spec }, i) => {
      const pairs = flown[i].map((t, k) => [t, base[k]]).filter(([t, b]) => t && b), lost = flown[i].length - pairs.length;
      const pace = pairs.reduce((sum, [t, b]) => sum + Math.log(b / t), 0) / pairs.length, off = pace - (ratingAsNew(spec) - 500) * POINT;
      const percent = (v) => `${v >= 0 ? '+' : ''}${(v * 100).toFixed(1)}%`;
      console.log(`${id.padEnd(11)}${name.padEnd(16)}rates ${ratingAsNew(spec)}  pace ${percent(pace)}  off by ${percent(off)}${lost ? `  ${lost} not finished` : ''}`);
      if (Math.abs(off) > OFF) flags[id].push(`The ${name} version is ${Math.abs(off * 100).toFixed(1)}% ${off > 0 ? 'quicker' : 'slower'} than its rating says`);
      if (lost) flags[id].push(`The ${name} version didn't get home in ${lost} of ${flown[i].length} runs`);
    });
    events.forEach((e, i) => {
      const home = ran[i].reduce((sum, r) => sum + r.home, 0) / ran[i].reduce((sum, r) => sum + r.of, 0), line = ran[i].map((r) => `${r.track} ${r.home} of ${r.of} home, ${r.gap.toFixed(0)} s apart`).join('; ');
      console.log(`${e.name.padEnd(18)}limit ${e.limit ?? 'none'}: ${line}`);
      if (home < HOME) for (const id of e.opens) flags[id]?.push(`Only ${Math.round(home * 100)}% get home in the ${e.name}`);
    });
  }
  for (const id of ids) {
    const own = SPECIALS.filter((e) => e.opens.includes(id));
    notes[id].push(`Opens: ${own.map((e) => e.name + (e.limit ? ` (up to ${e.limit})` : '')).join(', ')}.`);
  }
  if (does('--shoot')) {
    console.log('Photographing');
    await sheets(ids, notes, flags);
  }
  const bad = ids.filter((id) => flags[id].length);
  console.log(bad.length ? `\nTo look at:\n${bad.flatMap((id) => flags[id].map((line) => `  ${MODELS[id].name}: ${line}`)).join('\n')}` : '\nNothing flagged');
}

if (isMainThread) await main();
else {
  const [what, arg] = workerData;
  parentPort?.postMessage(await { rivals, fly, event: runEvent }[what](arg));
}
