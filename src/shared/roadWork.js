/**
 * What you can have done to a road machine of yours: the steps from the road to a racer (roadMachines.js), putting it back
 * as it was sold, and the stewards' inspection. Any machine at home can be worked on, on the stands or parked.
 * Rules only, no browser.
 */
import { MODELS, STEPS, CLASSES, needsOf, modelOf, cleanPrep, changedSlots, classOf } from './roadMachines.js';
import { addItem, garageSpec, newPrice, spareItems, fittedItem, isFreePart } from './garage.js';
import { allPods, viewOf } from './podBays.js';
import { onRoad } from './season.js';

/** Your machine with this id, wherever it stands: what its record, its slots and its spec are. Null if it isn't a road machine. */
function machine(g, id) {
  const view = viewOf(g, id), hull = fittedItem(view, 'hull')?.part, model = modelOf(hull);
  return view.pod.id === id && model ? { pod: view.pod, fitted: view.fitted, spec: garageSpec(view), name: model, model: MODELS[model], done: cleanPrep(hull, view.pod.prep) } : null;
}

/** The road machines you have, the one on the stands first: their ids. */
export const roadMachines = (g) => allPods(g).filter(({ id }) => machine(g, id)).map(({ id }) => id);
/** Do you have one of these models? */
export const hasModel = (g, models) => roadMachines(g).some((id) => models.includes(machine(g, id).name));

/** What a step costs a model. The race bodywork is a hull, and costs what that does. */
export const stepPrice = (model, step) => MODELS[model].steps[step] ?? newPrice('hull', MODELS[model].hulls[1]);

/** What the stewards look at before they stamp the papers: [{ ok, text }]. */
export function inspection(g, id) {
  const { spec, model, name, done, fitted } = machine(g, id);
  const needs = needsOf(name, 'papers').map((step) => ({ ok: done.includes(step), text: STEPS[step].name }));
  return [...needs, { ok: spec.parts.engines !== model.parts.engines, text: 'Racing engines, not the ones it was sold with' },
    { ok: Object.values(fitted).every((it) => it !== null), text: 'A part in every slot' }];
}

/**
 * A machine's steps in order: [{ id, step, price, done, why, undo }]. why: what stops it being done now, or null.
 * undo: what putting it back costs, or null if it can't be.
 */
export function stepsFor(g, id) {
  const { model, name, done } = machine(g, id);
  return Object.keys(model.steps).map((step) => {
    const def = STEPS[step], price = stepPrice(name, step), first = needsOf(name, step).find((need) => !done.includes(need));
    const failed = def.papers ? inspection(g, id).filter(({ ok }) => !ok) : [];
    const later = done.some((other) => STEPS[other].needs.includes(step));
    return { id: step, step: def, price, done: done.includes(step), undo: def.undo && done.includes(step) && !later ? Math.round(price * def.undo) : null,
      why: onRoad(g.season) ? 'Not until you are home' : failed.length ? `The stewards want: ${failed.map(({ text }) => text.toLowerCase()).join('; ')}` : first ? `First: ${STEPS[first].name.toLowerCase()}` : null };
  });
}

/** Has a step done to one of your road machines. { ok, text }. */
export function doStep(g, id, step) {
  const it = machine(g, id), todo = it && stepsFor(g, id).find((s) => s.id === step);
  if (!todo || todo.done) return { ok: false, text: 'There is nothing to do there' };
  if (todo.why) return { ok: false, text: todo.why };
  if (todo.price > g.credits) return { ok: false, text: `Not enough credits: it costs ${todo.price} cr` };
  g.credits -= todo.price;
  if (todo.step.body) {
    // Every panel is new, so the hull is too. The old ones are scrap.
    const old = it.fitted.hull;
    it.fitted.hull = addItem(g, { slot: 'hull', part: it.model.hulls[1], cond: 1 }).id;
    g.items = g.items.filter((item) => item.id !== old);
  }
  // A new name for the bodywork, or for the papers if it races in its own shell.
  if ((todo.step.body || todo.step.papers) && it.pod.name === it.model.name) it.pod.name = it.model.racer;
  it.pod.prep = [...it.done, step];
  return { ok: true, text: todo.step.papers ? `${it.pod.name}: stamped, numbered, and a ${CLASSES[it.model.races].name} from today` : `${it.pod.name}: ${todo.step.name.toLowerCase()} done` };
}

/** What putting a machine back as it was sold costs, or null if there is no way back or nothing to do. Parts it was sold with that you still have go back on; the rest are bought new. */
export function restorePrice(g, id) {
  const { spec, done, fitted, model, name } = machine(g, id);
  if (classOf(spec) === 'road' && Object.values(fitted).every((it) => it !== null)) return null;
  if (done.some((step) => STEPS[step].undo === undefined) || onRoad(g.season)) return null;
  return done.reduce((sum, step) => sum + Math.round(stepPrice(name, step) * STEPS[step].undo), 0)
    + wrongSlots(spec, fitted).filter((slot) => !ownSpare(g, slot, model.parts[slot])).reduce((sum, slot) => sum + newPrice(slot, model.parts[slot]), 0);
}
const wrongSlots = (spec, fitted) => [...new Set([...changedSlots(spec), ...Object.keys(fitted).filter((slot) => fitted[slot] === null)])];
const ownSpare = (g, slot, part) => spareItems(g, slot).filter((it) => it.part === part && !it.loan && !it.build).sort((a, b) => b.cond - a.cond)[0] ?? null;

/** Puts a road machine back as it was sold: the trim, and every part. What comes off goes on the rack. { ok, text }. */
export function restore(g, id) {
  const it = machine(g, id), price = it && restorePrice(g, id);
  if (price == null) return { ok: false, text: 'There is no way back to the road for it' };
  if (price > g.credits) return { ok: false, text: `Not enough credits: it costs ${price} cr` };
  g.credits -= price;
  for (const slot of wrongSlots(it.spec, it.fitted)) {
    const part = it.model.parts[slot];
    it.fitted[slot] = isFreePart(slot, part) ? part : (ownSpare(g, slot, part) ?? addItem(g, { slot, part, cond: 1 })).id;
  }
  it.pod.prep = [];
  return { ok: true, text: `${it.pod.name}: as it was sold, carpets and all` };
}
