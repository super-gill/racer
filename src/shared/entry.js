/**
 * Entry rules: what a pod must meet to be let into a career race. Owning a part is never restricted, only racing it.
 *
 * Every league has a rating limit (LEAGUES in season.js), and it goes by the pod's rating with its parts as new.
 * Some championships have a rule about the pod as well (rule in cups.js). Rivals meet the same rules.
 * The scrap dealer's loaner gets in everywhere, so there is always something to race.
 */
import { PARTS, SLOT_KEYS, BASE_PARTS, MAKERS } from './parts.js';
import { ratingAsNew } from './podBuild.js';
import { sanitizeSpec } from './podPresets.js';

const barred = (rule, slot, id) => !!rule?.bar && PARTS[slot][id].maker === rule.bar && id !== BASE_PARTS[slot];

/** Why a pod can't enter, in short sentences. Empty if it can. entry: { limit, rule } (eventEntry in season.js). */
export function entryProblems(spec, { limit, rule }) {
  const out = [], rating = ratingAsNew(spec);
  if (limit && rating > limit) out.push(`It rates ${rating} with its parts as new, and the limit is ${limit}.`);
  if (rule?.slot && spec.parts[rule.slot] !== rule.part) {
    const wanted = PARTS[rule.slot][rule.part].name;
    out.push(rule.part === 'none' ? `The ${PARTS[rule.slot][spec.parts[rule.slot]].name} must come off.` : `It needs the ${wanted}, not the ${PARTS[rule.slot][spec.parts[rule.slot]].name}.`);
  }
  const wrong = SLOT_KEYS.filter((slot) => barred(rule, slot, spec.parts[slot])).map((slot) => PARTS[slot][spec.parts[slot]].name);
  if (wrong.length) out.push(`These ${MAKERS[rule.bar].short} parts must come off: ${wrong.join(', ')}.`);
  return out;
}

/** A rival's pod made to meet a championship's rule: whatever it doesn't allow is swapped for what it does. */
export function meetRule(spec, rule) {
  if (!rule) return spec;
  const parts = Object.fromEntries(SLOT_KEYS.map((slot) => [slot,
    slot === rule.slot ? rule.part : barred(rule, slot, spec.parts[slot]) ? BASE_PARTS[slot] : spec.parts[slot]]));
  return sanitizeSpec({ ...spec, parts });
}
