/**
 * Entry rules: what a pod must meet to be let into a career race. Owning a part is never restricted, only racing it.
 *
 * Every league has a rating limit (LEAGUES in season.js), and it goes by the pod's rating with its parts as new.
 * Some championships have a rule about the pod as well (rule in cups.js). Rivals meet the same rules.
 * The events a road machine opens (specials.js) go by its class or its model instead, and may have a limit of their own.
 * The scrap dealer's loaner gets in everywhere, so there is always something to race.
 */
import { PARTS, SLOT_KEYS, BASE_PARTS, MAKERS } from './parts.js';
import { ratingAsNew } from './podBuild.js';
import { sanitizeSpec } from './podPresets.js';
import { legendDef } from './legends.js';
import { CLASSES, MODELS, STEPS, modelOf, classOf, changedSlots, prepOf } from './roadMachines.js';

const barred = (rule, slot, id) => !!rule?.bar && PARTS[slot][id].maker === rule.bar && id !== BASE_PARTS[slot];
/** The parts in a slot: one, or both engines a built engine's pieces came from. */
const partsIn = (spec, slot) => (slot === 'engines' && spec.build ? [...new Set([spec.build.burner.part, spec.build.turbine.part])] : [spec.parts[slot]]);

/**
 * The rules of an entry, one by one, and how a pod does against each. entry: { limit, rule } (eventEntry in season.js).
 * Returns [{ ok, rule, yours, text, slots, part }]:
 *   rule, yours  the rule in a few words, and what this pod has
 *   text         what is wrong, in a short sentence, if it isn't ok
 *   slots        the slots that break it. None if the whole pod rates too high
 *   part         what has to be in that slot, if the rule asks for one part ('none' for nothing)
 *   road         what a road machine is short of: 'model' (it has to be another one), 'restore' (put back as it was sold) or 'papers'
 */
export function entryChecks(spec, { limit, rule }) {
  const name = (slot, id = spec.parts[slot]) => PARTS[slot][id].name;
  /** @type {{ ok: boolean, rule: string, yours: string, text: string, slots: string[], part?: string, road?: string }[]} */
  const out = [], said = rule?.text.replace(/\.$/, '');
  if (limit) {
    const rating = ratingAsNew(spec);
    out.push({ ok: rating <= limit, rule: `Rating ${limit} or less`, yours: `yours is ${rating}`, slots: [],
      text: `It rates ${rating} with its parts as new, and the limit is ${limit}.` });
  }
  if (rule?.parts) {
    const { slot, parts } = rule;
    out.push({ ok: parts.includes(legendDef(spec.body)?.countsAs?.[slot] ?? spec.parts[slot]), rule: said, yours: `yours has the ${name(slot)}`, slots: [slot], text: `The ${name(slot)} is not allowed. ${rule.text}` });
  } else if (rule?.slot) {
    const { slot, part } = rule, none = part === 'none', on = spec.parts[slot] === 'none' ? 'none' : name(slot);
    out.push({ ok: spec.parts[slot] === part, rule: said, yours: `yours has ${on === 'none' ? on : `the ${on}`}`, slots: [slot], part,
      text: none ? `The ${on} must come off.` : `It needs the ${name(slot, part)}, not ${on === 'none' ? 'nothing' : `the ${on}`}.` });
  }
  const mine = modelOf(spec.parts.hull);
  if (rule?.model) {
    const { name: wanted } = MODELS[rule.model];
    out.push({ ok: mine === rule.model, rule: said, yours: `yours is ${mine ? `a ${MODELS[mine].name}` : 'not one'}`, slots: [], road: 'model', text: `It has to be a ${wanted}.` });
  }
  if (rule?.class) out.push(classCheck(spec, rule.class, mine));
  if (rule?.bar) {
    const found = SLOT_KEYS.map((slot) => ({ slot, bad: partsIn(spec, slot).filter((id) => barred(rule, slot, id)) })).filter(({ bad }) => bad.length);
    const slots = found.map(({ slot }) => slot), names = found.flatMap(({ slot, bad }) => bad.map((id) => name(slot, id))).join(', ');
    out.push({ ok: !slots.length, rule: said, yours: `yours has ${names || 'none'}`, slots, text: `These ${MAKERS[rule.bar].short} parts must come off: ${names}.` });
  }
  return out;
}

/** Is it in this class of road machines (roadMachines.js)? mine: the model it is, or null. */
function classCheck(spec, wanted, mine) {
  const { name, entered } = CLASSES[wanted], ok = classOf(spec) === wanted, check = { ok, rule: entered, slots: [] };
  if (!mine) return { ...check, yours: 'yours was never a road machine', road: 'model', text: 'It was never a road machine.' };
  if (ok) return { ...check, yours: `yours is a ${MODELS[mine].name}`, text: '' };
  if (wanted !== 'road') return MODELS[mine].races === wanted ? { ...check, yours: 'yours has none', road: 'papers', text: `It has no ${name} papers.` } : { ...check, yours: `yours can only have them for ${CLASSES[MODELS[mine].races].name}`, road: 'model', text: `It can't have ${name} papers.` };
  const done = prepOf(spec), changed = changedSlots(spec), what = [...done.map((step) => STEPS[step].name.toLowerCase()), ...changed.map((slot) => PARTS[slot][spec.parts[slot]].name)].join(', ');
  return { ...check, yours: `yours has: ${what}`, road: done.some((step) => STEPS[step].undo === undefined) ? 'model' : 'restore', text: `It isn't as it was sold: ${what}.` };
}

/** The rules a pod breaks, from entryChecks. Empty if it can enter. */
export const entryFaults = (spec, entry) => entryChecks(spec, entry).filter((check) => !check.ok);

/** Why a pod can't enter, in short sentences. */
export const entryProblems = (spec, entry) => entryFaults(spec, entry).map((f) => f.text);

/** A rival's pod made to meet a championship's rule: whatever it doesn't allow is swapped for what it does. */
export function meetRule(spec, rule) {
  if (!rule) return spec;
  const asked = (slot) => (!rule.parts ? rule.part : rule.parts.includes(spec.parts[slot]) ? spec.parts[slot] : rule.parts[0]);
  const parts = Object.fromEntries(SLOT_KEYS.map((slot) => [slot,
    slot === rule.slot ? asked(slot) : barred(rule, slot, spec.parts[slot]) ? BASE_PARTS[slot] : spec.parts[slot]]));
  return sanitizeSpec({ ...spec, parts });
}
