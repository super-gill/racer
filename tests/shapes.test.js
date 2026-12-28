/**
 * What a machine is to the air comes from how it is drawn (shapes.js): every card must match its drawing, every
 * cockpit must be made of something, and the shape must come out as anybody looking at it would expect.
 */
import * as cards from '../src/shared/shapeCards.js';
import { measureAll, mismatches } from '../tools/shape-cards.mjs';
import { dragArea, hullWeight, shapeStats } from '../src/shared/shapes.js';
import { KITS } from '../src/shared/kitbash.js';
import { PRESETS, sanitizeSpec } from '../src/shared/podPresets.js';
import { PARTS, BASE_PARTS } from '../src/shared/parts.js';
import { FRAME_GROUPS } from '../src/shared/tryOuts.js';
import { podBuild } from '../src/shared/podBuild.js';
import { LEGENDS } from '../src/shared/legends.js';
import { hullOf } from '../src/shared/kitbash.js';

const errors = [];
const check = (ok, text) => { if (!ok) errors.push(text); };
const specOf = (parts, kit) => sanitizeSpec({ ...PRESETS['Redline Special'], parts: { ...BASE_PARTS, ...parts }, kit });

const off = mismatches(cards, measureAll());
check(!off.length, `these are drawn differently from their cards. If that is what you meant, run: node tools/shape-cards.mjs\n    ${off.join('\n    ')}`);

// Every machine there is has a shape and a weight.
const machines = [...Object.keys(KITS).map((kit) => [kit, specOf({ hull: hullOf(kit) }, kit)]), ...Object.keys(PARTS.hull).filter((hull) => hull !== 'legend').map((hull) => [hull, specOf({ hull })]),
  ...Object.entries(LEGENDS).map(([body, { parts }]) => [body, sanitizeSpec({ parts, body })])];
for (const [name, spec] of machines) {
  const values = [dragArea(spec).total, hullWeight(spec), ...Object.values(shapeStats(spec))];
  check(values.every(Number.isFinite) && values[0] > 0 && values[1] > 0, `${name} has no shape, or is made of nothing: ${values}`);
}

// The stock frame is the measure of the rest, and bigger, blunter and heavier come out that way.
const slip = (parts, kit) => shapeStats(specOf(parts, kit)).slip, mass = (parts) => shapeStats(specOf(parts)).mass;
check(Object.values(shapeStats(specOf({}))).every((v) => Math.abs(v) < 1e-9), 'the stock frame is not the measure');
check(slip({ hull: 'digger' }) < slip({ hull: 'tourer' }) && slip({ hull: 'tourer' }) < slip({ hull: 'teardrop' }) && slip({ hull: 'teardrop' }) < slip({ hull: 'stiletto' }), 'a sleeker cockpit does not get further before the air is thick');
check(slip({ hull: 'teardrop', engines: 'haulmaster' }) < slip({ hull: 'teardrop' }), 'fat engines cost nothing');
check(mass({ hull: 'turret' }) > mass({ hull: 'teardrop' }), 'an armoured cockpit weighs no more than a carbon one');
// Two on the same hull with different cockpits are not the same to the air. Paint and whatever is bolted on for show are.
const kit = KITS.homestead, bare = { ...kit, bits: [], paint: '#123456' };
check(slip({ hull: 'tractor' }, kit) === slip({ hull: 'tractor' }, bare), 'paint or an ornament changes how a machine races');

// Frames to try: without air brakes a machine can only be steered on its engines, and has no slide catch.
for (const [group, frames] of Object.entries(FRAME_GROUPS)) {
  if (frames === PRESETS) continue;      // these are what they are: two go without on purpose
  for (const [name, spec] of Object.entries(frames)) check(podBuild(spec, 1).airBrake > 0, `${name} (${group}) has no air brakes`);
}

if (errors.length) { console.error(`FAIL: shapes\n  ${errors.join('\n  ')}`); process.exit(1); }
console.log(`ok   ${machines.length} machines race as they look`);
