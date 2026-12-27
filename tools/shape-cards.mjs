/**
 * Measures the drawn machines from dead ahead and writes src/shared/shapeCards.js, the shapes the simulation works
 * out air resistance and weight from (shapes.js). Run it after changing how a cockpit, an intake, a tank or a legendary
 * frame is drawn, and look at what it changes: a new shape is a new way of racing.
 *   node tools/shape-cards.mjs            write the file
 *   node tools/shape-cards.mjs --check    only say which cards no longer match the drawings (tests/shapes.test.js does this)
 *
 * A piece is looked at along the way it flies, in small squares. Each square counts for how squarely the first thing
 * the air meets there faces it, so a flat plate counts in full and a sharp nose hardly at all. The same from behind.
 */
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// The models need no screen, only somewhere to paint, and here nobody looks at the paint.
const paint = new Proxy({}, {
  get: (kept, key) => (key in kept ? kept[key] : key === 'measureText' ? () => ({ width: 10 }) : /Gradient|createPattern/.test(String(key)) ? () => ({ addColorStop() {} }) : () => {}),
  set: (kept, key, value) => { kept[key] = value; return true; },
});
/** @type {any} */ (globalThis).document ??= { createElement: () => ({ getContext: () => paint, width: 1, height: 1 }) };

const THREE = await import('three');
const { PodFactory } = await import('../src/client/podFactory.js');
const { makerBody } = await import('../src/client/makerBodies.js');
const { PRESETS, sanitizeSpec } = await import('../src/shared/podPresets.js');
const { KITS } = await import('../src/shared/kitbash.js');
const { PIECES_BY } = await import('../src/shared/kitPieces.js');
const { LEGENDS } = await import('../src/shared/legends.js');
const { PARTS } = await import('../src/shared/parts.js');
const { looksOf } = await import('../src/shared/makerLooks.js');
const { REFERENCE_ENGINE } = await import('../src/shared/shapes.js');

/** The side of a square, in units. */
const SQUARE = 0.04;
const round = (/** @type {number} */ v) => Math.round(v * 100) / 100;

/** A piece from the front and from behind: { face, lee: the flat plate that would stop as much air, skin: its outside }. hole: the air inside this far from its middle goes into the engine. */
function measure(/** @type {any} */ group, hole = 0) {
  group.updateMatrixWorld(true);
  const back = group.matrixWorld.clone().invert(), m = new THREE.Matrix4();
  /** @type {Map<number, number[]>[]} squares seen along each axis: [nearest from this side, squareness, furthest, squareness] */
  const views = [new Map(), new Map(), new Map()];
  const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], u = new THREE.Vector3(), v = new THREE.Vector3();
  group.traverse((/** @type {any} */ o) => {
    if (!o.isMesh || o.isInstancedMesh || o.material.blending === THREE.AdditiveBlending) return;
    for (let up = o; up && up !== group.parent; up = up.parent) if (!up.visible) return;
    m.multiplyMatrices(back, o.matrixWorld);
    const { position } = o.geometry.attributes, { index } = o.geometry, count = index ? index.count : position.count;
    for (let i = 0; i < count; i += 3) {
      corners.forEach((c, k) => c.fromBufferAttribute(position, index ? index.getX(i + k) : i + k).applyMatrix4(m));
      const [a, b, c] = corners.map((p) => p.toArray());
      const facing = u.subVectors(corners[1], corners[0]).cross(v.subVectors(corners[2], corners[0])).normalize().toArray();
      views.forEach((view, x) => {
        const y = (x + 1) % 3, z = (x + 2) % 3, D = (b[z] - a[z]) * (c[y] - a[y]) - (c[z] - a[z]) * (b[y] - a[y]);
        if (Math.abs(D) < 1e-10) return;
        const from = (/** @type {number} */ n) => Math.ceil(Math.min(a[n], b[n], c[n]) / SQUARE), to = (/** @type {number} */ n) => Math.max(a[n], b[n], c[n]) / SQUARE;
        for (let q = from(z); q <= to(z); q++) for (let p = from(y); p <= to(y); p++) {
          const dz = q * SQUARE - a[z], dy = p * SQUARE - a[y];
          const s = (dz * (c[y] - a[y]) - (c[z] - a[z]) * dy) / D, t = ((b[z] - a[z]) * dy - dz * (b[y] - a[y])) / D;
          if (s < -1e-6 || t < -1e-6 || s + t > 1 + 1e-6) continue;
          const at = a[x] + s * (b[x] - a[x]) + t * (c[x] - a[x]), key = q * 8192 + p, square = facing[x] ** 2, seen = view.get(key);
          if (!seen) view.set(key, [at, square, at, square]);
          else { if (at > seen[0]) { seen[0] = at; seen[1] = square; } if (at < seen[2]) { seen[2] = at; seen[3] = square; } }
        }
      });
    }
  });
  let face = 0, lee = 0;
  for (const [key, [, front, , rear]] of views[0]) {
    const q = Math.round(key / 8192), p = key - q * 8192;
    if (Math.hypot(q, p) * SQUARE < hole) continue;
    face += front; lee += rear;
  }
  return { face: face * SQUARE ** 2, lee: lee * SQUARE ** 2, skin: 2 * SQUARE ** 2 * views.reduce((sum, view) => sum + view.size, 0) };
}

const base = PRESETS['Redline Special'];
const machine = (/** @type {any} */ spec) => PodFactory.buildPod(spec, { textureSize: 4 });
/** One engine of the reference size, with these pieces on it. */
function engine(/** @type {any} */ pieces) {
  const spec = sanitizeSpec({ ...base, kit: 'reference' }), nothing = { intake: null, tank: 'none', detail: 'none' };
  /** @type {any} */ (KITS).reference = { body: null, engines: { ...nothing, ...pieces } };
  spec.kit = 'reference';
  const model = machine(spec);
  delete KITS.reference;
  // A formula frame's cowl goes by the engine under it (client/formulaBodies.js), and swallows as much of what it meets as any intake.
  return measure(model.engines[1].group, (pieces.slim ? REFERENCE_ENGINE.bodyRadius * 1.08 : REFERENCE_ENGINE.intakeRadius) * 0.8);
}

/** Every card, by kind and then by the piece's name (makerLooks.js). */
export function measureAll() {
  /** @type {Record<string, Set<string>>} */
  const names = { bodies: new Set(), intakes: new Set(), tanks: new Set() }, slim = new Set();
  const note = (/** @type {any} */ looks) => {
    if (looks.body) names.bodies.add(looks.body);
    for (const e of [looks.engines ?? looks].flat()) {
      if (e.intake) names.intakes.add(e.intake);
      if (e.slim) slim.add(e.intake);
      names.tanks.add(e.tank);
    }
  };
  Object.values(KITS).forEach(note);
  for (const slot of ['hull', 'engines', 'intakes', 'tank']) for (const id of Object.keys(PARTS[slot])) {
    // With each engine, as the standard parts take after it.
    for (const engines of slot === 'intakes' || slot === 'tank' ? Object.keys(PARTS.engines) : [base.parts.engines]) note(looksOf(sanitizeSpec({ ...base, parts: { ...base.parts, engines, [slot]: id } })));
  }
  for (const by of Object.values(PIECES_BY)) { by.bodies.forEach((b) => names.bodies.add(b)); by.intakes.forEach((i) => names.intakes.add(i)); by.tanks.forEach((t) => names.tanks.add(t)); }

  const card = (/** @type {{ face: number, lee: number, skin: number }} */ m) => [round(m.face), round(m.lee), Math.round(m.skin * 10) / 10];
  const cards = (/** @type {Iterable<string>} */ list, /** @type {(name: string) => number[]} */ make) => Object.fromEntries([...list].sort().map((name) => [name, make(name)]));
  const bare = engine({}), extra = (/** @type {any} */ pieces) => { const m = engine(pieces); return [round(m.face - bare.face), round(m.lee - bare.lee)]; };
  const plain = machine(sanitizeSpec(base));
  return {
    BODIES: { plain: card(measure(plain.cockpit)), ...cards(names.bodies, (look) => card(measure(makerBody(look, undefined, { paintwork: '#888888' })))) },
    ENGINES: { plain: card(bare).slice(0, 2), ...cards(names.intakes, (intake) => card(engine({ intake, ...(slim.has(intake) ? { slim: true } : {}) })).slice(0, 2)) },
    TANKS: cards(names.tanks, (tank) => extra({ tank })),
    LEGENDARY: cards(Object.keys(LEGENDS), (id) => {
      const spec = sanitizeSpec({ parts: LEGENDS[id].parts, body: id }), model = machine(spec);
      return [...card(measure(model.cockpit)), ...card(measure(model.engines[1].group, spec.engine.intakeRadius * 0.8)).slice(0, 2)];
    }),
  };
}

const TEXT = {
  BODIES: 'Cockpits: [face, lee, skin].',
  ENGINES: 'Engines of the reference size, by the structure round their mouths: [face, lee], the engine and all.',
  TANKS: 'What a tank on the side of one adds: [face, lee].',
  LEGENDARY: 'Legendary frames, which look like nothing else: cockpit [face, lee, skin], then one engine [face, lee].',
};
const FILE = new URL('../src/shared/shapeCards.js', import.meta.url);

/** The cards that don't match the drawings: a line of text for each. */
export function mismatches(/** @type {any} */ kept, /** @type {any} */ now = measureAll()) {
  const off = [];
  for (const kind of Object.keys(TEXT)) for (const name of new Set([...Object.keys(kept[kind]), ...Object.keys(now[kind])])) {
    const was = kept[kind][name], is = now[kind][name];
    if (!was || !is || is.some((/** @type {number} */ v, /** @type {number} */ i) => Math.abs(v - was[i]) > 0.02 + 0.02 * Math.abs(v))) off.push(`${kind} ${name}: stored ${was ?? 'nothing'}, drawn ${is ?? 'nothing'}`);
  }
  return off;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const now = measureAll();
  if (process.argv.includes('--check')) console.log(mismatches(await import(FILE.href), now).join('\n') || 'Every card matches its drawing.');
  else writeFileSync(FILE, `/**
 * What each piece of a machine is to the air, for shapes.js to work out drag and weight from. Data only, written by
 * tools/shape-cards.mjs: change a drawing and run that, don't type numbers in here.
 *
 *   face   what it shows the wind: the size, in square units, of the flat plate that would stop as much air
 *   lee    the same for what it drags along behind it
 *   skin   its outside, in square units
 */

${Object.entries(TEXT).map(([kind, text]) => `/** ${text} @type {Record<string, number[]>} */
export const ${kind} = {
${Object.entries(now[kind]).map(([name, card]) => `  ${name}: [${card.join(', ')}],`).join('\n')}
};
`).join('\n')}`);
}
